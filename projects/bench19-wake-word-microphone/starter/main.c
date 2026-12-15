// EXPECT: BENCH19 OK
/* Bench lab 19: a wake word from a real microphone. A MAX9814 module's output goes to GP26
 * (ADC input 0). The ADC free-runs at 8 kHz, paced by its own timer, and a DMA channel copies
 * every sample into a 16 kB ring, so the CPU only reads the newest second when it wants one.
 * Two modes, chosen at power-up:
 *   detect (default)       Lab 7's int8 sound model on the newest 1 s every 0.25 s, WAKE events
 *   record (GP15 held low  each button press records the next 1 s and prints it for
 *   while starting)        host/record.py: "CLIP n", lines "C v v ...", "END n" */
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "hardware/adc.h"
#include "hardware/dma.h"
#include "pico/stdlib.h"
#include "lab.h"

#define MIC_PIN       26                 // GP26 = ADC input 0 (RP2350 datasheet, 12.4.2.1)
#define BUTTON_PIN    15                 // to GND, internal pull-up
#define ADC_CLK_HZ    48000000u          // clk_adc must be 48 MHz (RP2350 datasheet, 12.4.3)
#define RING_SAMPLES  8192u              // a little more than the 1 s window
#define RING_BITS     14                 // 8192 samples of 2 bytes = 2^14 bytes
#define RING_MASK     (RING_SAMPLES - 1u)
#define HOP           2000u              // a new window every 0.25 s
#define VOTE          3                  // the last 3 windows ...
#define VOTE_NEEDED   2                  // ... of which 2 must say "keyword"
#define REFRACTORY    4                  // windows after a wake in which no new wake fires
#define KEYWORD       1                  // class number of the keyword in model_data.h

// A DMA ring wraps the low RING_BITS bits of the write address, so the buffer must start on a
// boundary of its own size (lesson 65).
static uint16_t ring[RING_SAMPLES] __attribute__((aligned(1u << RING_BITS)));
static int dma_ch;
static int16_t window[LAB_WINDOW][LAB_AXES];

// Index in ring[] of the next sample the DMA will write.
static uint32_t write_pos(void) {
    return ((uint32_t)dma_hw->ch[dma_ch].write_addr - (uint32_t)(uintptr_t)ring) / sizeof ring[0] & RING_MASK;
}

static void dma_start(uint dreq) {
    dma_channel_config c = dma_channel_get_default_config(dma_ch);
    channel_config_set_transfer_data_size(&c, DMA_SIZE_16);
    channel_config_set_read_increment(&c, false);         // always the FIFO register
    channel_config_set_write_increment(&c, true);
    channel_config_set_ring(&c, true, RING_BITS);         // wrap the write address
    channel_config_set_dreq(&c, dreq);                    // one transfer per ADC request
    dma_channel_configure(dma_ch, &c, ring, &adc_hw->fifo, dma_encode_endless_transfer_count(), true);
}

static void mic_start(void) {
    adc_init();
    adc_gpio_init(MIC_PIN);
    adc_select_input(0);
    adc_fifo_setup(true, true, 1, false, false);          // FIFO on, DREQ at 1 sample, 12 bits
    adc_set_clkdiv((float)(ADC_CLK_HZ / LAB_RATE_HZ - 1)); // a conversion every 1 + 5999 clocks
    dma_ch = dma_claim_unused_channel(true);
    dma_start(DREQ_ADC);                                  // 48 on the RP2350 (datasheet, 12.6.4.1)
    adc_run(true);
    sleep_ms(20);
    if (write_pos() == 0) {
        /* Wokwi's Pico 2 model raises the ADC's request on 36, the RP2040's number for it, so no
         * transfer has happened yet. The real RP2350 never takes this branch. */
        printf("note: no DMA transfers on DREQ %d, using 36 as in Wokwi's model\n", DREQ_ADC);
        dma_channel_abort(dma_ch);
        adc_fifo_drain();
        dma_start(36);
    }
}

// Samples written since the last call, kept as a running total. Called at least once a second,
// so the ring never wraps more than once between two calls.
static uint32_t total_samples(void) {
    static uint32_t last, total;
    uint32_t pos = write_pos();
    total += (pos - last) & RING_MASK;
    last = pos;
    return total;
}

/* Copies the newest LAB_WINDOW samples, oldest first, into window[], minus their mean. The
 * MAX9814 output sits at about 1.23 V, roughly 1 530 counts, while the training clips are
 * centred at 0. */
static void copy_newest(void) {
    /* TODO(learner): copy the LAB_WINDOW samples that end just before write_pos(), oldest first,
     * wrapping round the ring with RING_MASK, and subtract their mean. As it stands this copies
     * the start of the ring, whatever its age, and subtracts a fixed 2048. */
    for (uint32_t i = 0; i < LAB_WINDOW; i++) {
        window[i][0] = (int16_t)((int32_t)ring[i] - 2048);
    }
}

/* --- Record mode -------------------------------------------------------------------------- */

static void record(void) {
    printf("BENCH19 RECORD rate=%d\n", LAB_RATE_HZ);
    while (!gpio_get(BUTTON_PIN)) {                       // wait for the start-up press to end
        total_samples();
        sleep_ms(10);
    }
    for (unsigned n = 1;; n++) {
        while (gpio_get(BUTTON_PIN)) {                    // wait for a press
            total_samples();
            sleep_ms(5);
        }
        uint32_t end = total_samples() + LAB_WINDOW;      // the next second
        while (total_samples() < end) {
            sleep_ms(5);
        }
        copy_newest();
        printf("CLIP %u\n", n);
        for (int i = 0; i < LAB_WINDOW; i += 20) {
            printf("C");
            for (int k = i; k < i + 20; k++) {
                printf(" %d", window[k][0]);
                total_samples();
            }
            printf("\n");
        }
        printf("END %u\n", n);
        while (!gpio_get(BUTTON_PIN)) {                   // one clip per press
            total_samples();
            sleep_ms(10);
        }
    }
}

/* --- Detect mode -------------------------------------------------------------------------- */

static int recent[VOTE];
static int since = REFRACTORY;

static bool wake(int c) {
    memmove(&recent[1], &recent[0], (VOTE - 1) * sizeof recent[0]);
    recent[0] = c;
    since++;
    int votes = 0;
    for (int k = 0; k < VOTE; k++) {
        votes += recent[k] == KEYWORD;
    }
    if (c == KEYWORD && votes >= VOTE_NEEDED && since > REFRACTORY) {
        since = 0;
        return true;
    }
    return false;
}

static void detect_loop(void) {
    uint32_t next = total_samples() + LAB_WINDOW, wakes = 0, windows = 0;
    uint64_t t_start = time_us_64();
    while (true) {
        if (total_samples() < next) {
            sleep_ms(2);
            continue;
        }
        next += HOP;
        copy_newest();
        uint64_t t0 = time_us_64();
        int c = lab_classify((const int16_t (*)[LAB_AXES])window);
        uint32_t us = (uint32_t)(time_us_64() - t0);
        windows++;
        if (wake(c)) {
            wakes++;
            float hours = (float)(time_us_64() - t_start) / 3.6e9f;
            printf("WAKE %lu after %.2f h\n", (unsigned long)wakes, (double)hours);
        }
#ifdef DIAG
        float sq = 0.0f;                                  // the window's RMS level in counts
        for (int i = 0; i < LAB_WINDOW; i++) {
            sq += (float)window[i][0] * (float)window[i][0];
        }
        printf("window %-7s %5lu us  rms %4.0f\n", LAB_CLASS_NAMES[c], (unsigned long)us, (double)sqrtf(sq / LAB_WINDOW));
#else
        (void)us;
#endif
        if (total_samples() > next + LAB_WINDOW - HOP) {
            printf("too slow: windows are being skipped\n");
            next = total_samples() + HOP;
        }
        if (windows % 14400u == 0) {                      // every hour of windows
            printf("%lu windows, %lu wakes\n", (unsigned long)windows, (unsigned long)wakes);
        }
    }
}

static bool model_check(void) {
    int agree = 0;
    for (int i = 0; i < NTEST; i++) {
        agree += lab_classify(TEST_WINDOWS[i]) == TEST_HOST_CLASS[i];
    }
    printf("model %s: %d classes, %d of %d replayed windows as numpy\n", LAB_KIND_NAME, LAB_CLASSES, agree, NTEST);
    return agree == NTEST;
}

int main(void) {
    stdio_init_all();
    gpio_init(BUTTON_PIN);
    gpio_set_dir(BUTTON_PIN, GPIO_IN);
    gpio_pull_up(BUTTON_PIN);
    sleep_ms(200);
    printf("\nBench lab 19: a wake word from a real microphone\n");
    mic_start();
    if (!gpio_get(BUTTON_PIN)) {
        record();
    }
    if (!model_check()) {
        printf("BENCH19 FAILED: the classifier differs from numpy\n");
    }
    uint32_t n0 = total_samples();                        // the model check took about 0.5 s
    uint64_t t0 = time_us_64();
    while (time_us_64() - t0 < 500000u) {
        total_samples();
        sleep_ms(5);
    }
    float rate = (float)(total_samples() - n0) * 1e6f / (float)(time_us_64() - t0);
    printf("rate %.0f Hz\n", (double)rate);
    if (rate > 0.99f * LAB_RATE_HZ && rate < 1.01f * LAB_RATE_HZ) {
        printf("BENCH19 OK\n");
    }
    detect_loop();
}
