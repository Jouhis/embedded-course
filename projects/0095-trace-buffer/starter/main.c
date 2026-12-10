/* Lesson 95: an event trace in RAM, printed over the UART after the run.
 *
 * Blue Pill on its 8 MHz internal oscillator (HSI). TIM2 counts microseconds in 16 bits, and SysTick
 * interrupts once a millisecond. A cooperative loop runs three jobs:
 *   sample   every 2 ms, about 150 us of work
 *   control  every 10 ms, about 400 us of work
 *   display  every 50 ms, about 1 ms of work, and on every second run it also "saves the settings",
 *            a 5 ms busy wait that stands in for a flash erase
 * Every job start and end, and every SysTick entry and exit, goes into a 1024-entry ring buffer.
 * After 400 ms the trace stops and the buffer is printed, oldest event first, one event per line:
 *   <time in us> +name    a start
 *   <time in us> -name    an end
 * Paste the lines into the trace explorer in lesson 95 to find the late samples.
 *
 * Serial: USART1 TX on PA9, 115200 baud.
 */
#include <stdbool.h>
#include <stdint.h>
#include "stm32f1xx.h"

#define TRACE_SIZE       1024u              /* a power of two, so the slot is head & TRACE_MASK */
#define TRACE_MASK       (TRACE_SIZE - 1u)
#define RUN_MS           400u               /* stop tracing after this many SysTick interrupts */
#define TICKS_PER_US     1u                 /* TIM2 runs at 1 MHz */
#define SAMPLE_PERIOD_MS 2u
#define CONTROL_PERIOD_MS 10u
#define DISPLAY_PERIOD_MS 50u
#define SAMPLE_WORK_US   150u
#define CONTROL_WORK_US  400u
#define DISPLAY_WORK_US  1000u
#define SAVE_WORK_US     5000u              /* the slow part: every second display run */

typedef enum { EV_START = 0, EV_END = 1 } ev_kind_t;
typedef enum { ID_TICK = 0, ID_SAMPLE, ID_CONTROL, ID_DISPLAY, ID_COUNT } ev_id_t;
static const char *const k_names[ID_COUNT] = { "tick", "sample", "control", "display" };

/* Four bytes per event, so 1024 events take 4 KB of the Blue Pill's 20 KB of SRAM. */
typedef struct {
    uint16_t t_us;   /* TIM2 count: 1 us per count, wraps every 65.536 ms */
    uint8_t kind;    /* EV_START or EV_END */
    uint8_t id;      /* which job or interrupt */
} trace_event_t;

static trace_event_t s_trace[TRACE_SIZE];
static volatile uint32_t s_trace_head;     /* events written so far; never reset, only masked */
static volatile bool s_trace_on = true;
static volatile uint32_t s_ms;             /* milliseconds since start, from SysTick */

/* ---------- UART output (polled, used only after the trace has stopped) ---------- */

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    GPIOA->CRH = (GPIOA->CRH & ~(0xFU << 4)) | (0xBU << 4);   /* PA9: AF push-pull, 50 MHz */
    USART1->BRR = SystemCoreClock / 115200U;
    USART1->CR1 = USART_CR1_TE | USART_CR1_UE;
}

static void uart_putc(char c) {
    while ((USART1->SR & USART_SR_TXE) == 0) { }
    USART1->DR = (uint8_t)c;
}

static void uart_puts(const char *s) {
    while (*s) {
        uart_putc(*s++);
    }
}

static void uart_put_u32(uint32_t v) {
    char buf[11];
    int i = 0;
    do {
        buf[i++] = (char)('0' + (v % 10u));
        v /= 10u;
    } while (v != 0u);
    while (i > 0) {
        uart_putc(buf[--i]);
    }
}

/* ---------- The trace ---------- */

/* Called from the main loop and from SysTick_Handler. Interrupts are masked while the slot is taken
 * and filled, so an interrupt can never write into the same slot, and the timestamp order matches
 * the slot order. PRIMASK is restored, not cleared, so the call is also safe inside the handler. */
static void trace_record(ev_kind_t kind, ev_id_t id) {
    /* TODO(learner): store one event.
     * 1. Save PRIMASK with __get_PRIMASK() and mask interrupts with __disable_irq().
     * 2. If s_trace_on, take the slot s_trace[s_trace_head & TRACE_MASK], fill in t_us from TIM2->CNT,
     *    kind and id, and add one to s_trace_head.
     * 3. Restore PRIMASK with __set_PRIMASK(), so the call is also safe inside SysTick_Handler. */
    (void)kind;
    (void)id;
}

/* Prints the events still in the ring, oldest first. The 16-bit timestamps are unwrapped on the way
 * out: the difference of two uint16_t counts is right as long as consecutive events are less than
 * 65.536 ms apart, and SysTick guarantees an event every millisecond. */
static void trace_dump(void) {
    uint32_t head = s_trace_head;
    uint32_t count = (head < TRACE_SIZE) ? head : TRACE_SIZE;
    uint32_t first = head - count;
    if (count == 0u) {
        uart_puts("TRACE EMPTY: trace_record() stored nothing\r\n");
        return;
    }
    uint16_t prev = s_trace[first & TRACE_MASK].t_us;
    uint32_t t = 0u;
    for (uint32_t i = first; i != head; i++) {
        const trace_event_t *e = &s_trace[i & TRACE_MASK];
        /* TODO(learner): unwrap the 16-bit timestamp. As written, t jumps back to a small number
         * every 65.536 ms. Add the step since the previous event instead: (uint16_t)(e->t_us - prev),
         * then remember e->t_us in prev. */
        t = e->t_us;
        (void)prev;
        uart_put_u32(t);
        uart_puts(e->kind == EV_START ? " +" : " -");
        uart_puts(k_names[e->id]);
        uart_puts("\r\n");
    }
    uart_puts("TRACE OK ");
    uart_put_u32(count);
    uart_puts(" events\r\n");
}

/* ---------- Time ---------- */

static void timers_init(void) {
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    TIM2->PSC = (SystemCoreClock / 1000000U) * TICKS_PER_US - 1U;   /* 8 MHz / 8 = 1 MHz */
    TIM2->ARR = 0xFFFFU;
    TIM2->EGR = TIM_EGR_UG;                /* load the prescaler now, not at the first overflow */
    TIM2->CR1 = TIM_CR1_CEN;

    SysTick->LOAD = (SystemCoreClock / 1000U) - 1U;                 /* one interrupt per ms */
    SysTick->VAL = 0U;
    SysTick->CTRL = SysTick_CTRL_CLKSOURCE_Msk | SysTick_CTRL_TICKINT_Msk | SysTick_CTRL_ENABLE_Msk;
}

void SysTick_Handler(void) {
    trace_record(EV_START, ID_TICK);
    s_ms++;
    trace_record(EV_END, ID_TICK);
}

/* Busy work measured on TIM2, standing in for real computation. */
static void spin_us(uint16_t us) {
    uint16_t start = (uint16_t)TIM2->CNT;
    while ((uint16_t)((uint16_t)TIM2->CNT - start) < us) { }
}

/* ---------- The jobs ---------- */

static void job_sample(void) {
    spin_us(SAMPLE_WORK_US);
}

static void job_control(void) {
    spin_us(CONTROL_WORK_US);
}

static void job_display(void) {
    static uint32_t runs;
    spin_us(DISPLAY_WORK_US);
    runs++;
    if ((runs % 2u) == 0u) {
        spin_us(SAVE_WORK_US);             /* the settings save: nothing else runs meanwhile */
    }
}

typedef struct {
    ev_id_t id;
    uint32_t period_ms;
    uint32_t next_ms;                      /* the next release time */
    void (*run)(void);
} job_t;

static job_t s_jobs[] = {
    { ID_SAMPLE,  SAMPLE_PERIOD_MS,  0u, job_sample },
    { ID_CONTROL, CONTROL_PERIOD_MS, 0u, job_control },
    { ID_DISPLAY, DISPLAY_PERIOD_MS, 0u, job_display },
};

int main(void) {
    SystemCoreClockUpdate();
    uart_init();
    timers_init();

    while (s_ms < RUN_MS) {
        for (uint32_t j = 0u; j < sizeof s_jobs / sizeof s_jobs[0]; j++) {
            job_t *job = &s_jobs[j];
            if ((int32_t)(s_ms - job->next_ms) >= 0) {   /* released: wrap-safe comparison */
                job->next_ms += job->period_ms;
                trace_record(EV_START, job->id);
                job->run();
                trace_record(EV_END, job->id);
            }
        }
    }

    s_trace_on = false;                    /* freeze the trace, then print it at leisure */
    trace_dump();
    while (1) { }
}
