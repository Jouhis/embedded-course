// Lesson 65: DMA on the RP2040. The ADC samples a pot at 1 kHz and a DMA channel, paced by the
// ADC's data request, copies the samples into RAM while the CPU does something else.
// EXPECT: ADC DMA OK
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include "hardware/adc.h"
#include "hardware/dma.h"
#include "pico/stdlib.h"

#define POT_PIN       26        // GP26 = ADC input 0
#define ADC_CLK_HZ    48000000u // the ADC's clock (RP2040 datasheet, section 4.9.2.2)
#define SAMPLE_HZ     1000u     // one sample per millisecond
#define N_SAMPLES     256       // one-shot capture: 256 ms of samples
#define RING_WORDS    64        // ring buffer: 64 samples of 16 bits = 128 bytes
#define RING_BITS     7         // the ring wraps every 2^7 = 128 bytes

static uint16_t capture[N_SAMPLES];
// A DMA ring wraps the address's low RING_BITS bits, so the buffer must start on a boundary
// of its own size (RP2040 datasheet, section 2.5.7, CH0_CTRL_TRIG.RING_SIZE).
static uint16_t ring[RING_WORDS] __attribute__((aligned(1u << RING_BITS)));

// The ADC free-runs and pushes each result into its FIFO; the FIFO raises DREQ_ADC whenever it
// holds a sample, which is what paces the DMA.
static void adc_start_free_running(void) {
    adc_init();
    adc_gpio_init(POT_PIN);
    adc_select_input(0);
    adc_fifo_setup(true,     // write each result to the FIFO
                   true,     // raise DREQ when the FIFO holds at least the threshold
                   1,        // threshold: one sample
                   false,    // no error flag in bit 15
                   false);   // keep all 12 bits (no shift to 8)
    adc_set_clkdiv((float)(ADC_CLK_HZ / SAMPLE_HZ - 1));   // one sample every (1 + div) ADC clocks
}

// The channel's configuration: 16-bit transfers from the ADC FIFO (fixed address) into RAM
// (incrementing address), one transfer each time the ADC raises its DREQ.
static dma_channel_config adc_dma_config(int ch) {
    dma_channel_config c = dma_channel_get_default_config(ch);
    channel_config_set_transfer_data_size(&c, DMA_SIZE_16);
    channel_config_set_read_increment(&c, false);    // always the FIFO register
    channel_config_set_write_increment(&c, true);    // walk through the buffer
    channel_config_set_dreq(&c, DREQ_ADC);           // wait for a sample before each transfer
    return c;
}

int main(void) {
    stdio_init_all();
    sleep_ms(100);
    adc_start_free_running();
    int ch = dma_claim_unused_channel(true);

    // 1. One-shot capture: TRANS_COUNT = 256, so the channel stops by itself after 256 samples.
    dma_channel_config c = adc_dma_config(ch);
    dma_channel_configure(ch, &c, capture, &adc_hw->fifo, N_SAMPLES, true);
    uint64_t t0 = time_us_64();
    adc_run(true);
    uint32_t spins = 0;
    while (dma_channel_is_busy(ch)) {
        spins++;                                     // the CPU is free: count what it could do
    }
    uint32_t ms = (uint32_t)((time_us_64() - t0) / 1000u);
    adc_run(false);
    adc_fifo_drain();

    uint32_t sum = 0;
    uint16_t lo = 0xFFFF, hi = 0;
    for (int i = 0; i < N_SAMPLES; i++) {
        sum += capture[i];
        if (capture[i] < lo) lo = capture[i];
        if (capture[i] > hi) hi = capture[i];
    }
    printf("capture: %d samples in %lu ms, mean %lu (min %u, max %u), CPU loop ran %lu times\n",
           N_SAMPLES, (unsigned long)ms, (unsigned long)(sum / N_SAMPLES), lo, hi, (unsigned long)spins);
    bool ok = ms >= 240 && ms <= 280 && spins > 1000;

    // 2. Ring mode: the write address wraps inside the 128-byte buffer, and a huge TRANS_COUNT
    //    keeps the channel running, so the buffer always holds the newest 64 samples.
    channel_config_set_ring(&c, true, RING_BITS);   // true: wrap the write address
    dma_channel_configure(ch, &c, ring, &adc_hw->fifo, 0xFFFFFFFFu, true);
    adc_run(true);
    sleep_ms(500);
    uint32_t left = dma_hw->ch[ch].transfer_count;
    uint32_t done = 0xFFFFFFFFu - left;
    uint32_t newest = (dma_hw->ch[ch].write_addr - (uint32_t)(uintptr_t)ring) / sizeof ring[0];
    printf("ring: %lu samples written in 500 ms, next write at ring[%lu]\n", (unsigned long)done, (unsigned long)newest);
    ok = ok && done >= 480 && done <= 520 && newest < RING_WORDS && newest == done % RING_WORDS;

    printf(ok ? "ADC DMA OK\n" : "ADC DMA FAILED\n");
    while (true) {
        tight_loop_contents();
    }
}
