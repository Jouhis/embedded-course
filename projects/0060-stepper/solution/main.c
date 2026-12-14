// Lesson 60: a stepper motor on an A4988 driver, with an acceleration ramp timed by an alarm.
// EXPECT: STEPPER OK
#include <math.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include "pico/stdlib.h"

#define STEP_PIN      2        // A4988 STEP: a low-to-high edge advances one step (A4988 datasheet, Step Input)
#define DIR_PIN       3        // A4988 DIR: 1 = clockwise in Wokwi's part
#define ENABLE_PIN    4        // A4988 ENABLE: active low, high turns every output off
#define STEP_HIGH_US  2        // the datasheet's minimum STEP high time is 1 us (Figure 1, tA)

#define V_START       200.0f   // steps/s: slow enough to start from rest without a ramp
#define V_MAX         1000.0f  // steps/s: the cruise speed
#define ACCEL         2000.0f  // steps/s^2: how fast the speed may change
#define MOVE_STEPS    800      // four turns at full step (200 steps a revolution)

// One move, shared between main() and the alarm callback. The callback runs in an interrupt,
// so main() only reads `busy` until the move is over, and reads the rest afterwards.
typedef struct {
    volatile bool busy;
    int32_t left;              // steps still to take
    int dir;                   // +1 clockwise, -1 counterclockwise
    float v;                   // current speed in steps/s
    uint32_t first_us;         // interval before the first step
    uint32_t fastest_us;       // shortest interval of the move
    uint32_t last_us;          // interval before the last step
} move_t;

static move_t mv;
static volatile int32_t position;   // in steps, counted by the callback

// The speed for the next step. Constant acceleration means v^2 grows by 2 * a for every step
// (v^2 = v0^2 + 2 a s, with s = 1 step). The move slows down once the steps left are no more
// than the steps it takes to get back to V_START at the same rate.
static float next_speed(float v, int32_t left) {
    float steps_to_stop = (v * v - V_START * V_START) / (2.0f * ACCEL);
    if ((float)left <= steps_to_stop) {
        return sqrtf(fmaxf(V_START * V_START, v * v - 2.0f * ACCEL));
    }
    return fminf(V_MAX, sqrtf(v * v + 2.0f * ACCEL));
}

static uint32_t interval_us(float v) {
    return (uint32_t)(1e6f / v + 0.5f);
}

// The alarm callback: one STEP pulse, then the time to the next one. A negative return value
// reschedules the alarm that many microseconds after the time it was *scheduled* to fire, so
// the intervals do not drift by the time the callback itself takes (pico/time.h).
static int64_t step_alarm(alarm_id_t id, void *user_data) {
    (void)id; (void)user_data;
    gpio_put(STEP_PIN, 1);
    busy_wait_us_32(STEP_HIGH_US);
    gpio_put(STEP_PIN, 0);

    position += mv.dir;
    if (--mv.left == 0) {
        mv.busy = false;
        return 0;                                   // 0: do not reschedule
    }
    mv.v = next_speed(mv.v, mv.left);
    uint32_t us = interval_us(mv.v);
    if (us < mv.fastest_us) mv.fastest_us = us;
    mv.last_us = us;
    return -(int64_t)us;
}

// Start a move and wait for it. DIR is set long before the first STEP edge: the datasheet asks
// for 200 ns of setup time (Figure 1, tC), and the first step comes one interval later.
static uint32_t move(int32_t steps, int dir) {
    gpio_put(DIR_PIN, dir > 0);
    mv.left = steps;
    mv.dir = dir;
    mv.v = V_START;
    mv.first_us = interval_us(V_START);
    mv.fastest_us = mv.first_us;
    mv.last_us = mv.first_us;
    mv.busy = true;
    uint64_t t0 = time_us_64();
    add_alarm_in_us(mv.first_us, step_alarm, NULL, true);
    while (mv.busy) {
        tight_loop_contents();
    }
    return (uint32_t)((time_us_64() - t0) / 1000u);
}

int main(void) {
    stdio_init_all();
    gpio_init(STEP_PIN);   gpio_set_dir(STEP_PIN, GPIO_OUT);   gpio_put(STEP_PIN, 0);
    gpio_init(DIR_PIN);    gpio_set_dir(DIR_PIN, GPIO_OUT);    gpio_put(DIR_PIN, 0);
    gpio_init(ENABLE_PIN); gpio_set_dir(ENABLE_PIN, GPIO_OUT); gpio_put(ENABLE_PIN, 0);   // outputs on
    sleep_ms(10);   // the A4988 wants 1 ms after leaving sleep before the first step

    float ramp = (V_MAX * V_MAX - V_START * V_START) / (2.0f * ACCEL);
    printf("ramp: %.0f to %.0f steps/s takes %.0f steps\n", V_START, V_MAX, ramp);

    uint32_t ms = move(MOVE_STEPS, +1);
    printf("cw  %d steps in %lu ms: first %lu us, fastest %lu us, last %lu us\n", MOVE_STEPS,
           (unsigned long)ms, (unsigned long)mv.first_us, (unsigned long)mv.fastest_us, (unsigned long)mv.last_us);
    bool ok = mv.fastest_us == interval_us(V_MAX) && mv.last_us >= 4000u;

    sleep_ms(500);
    ms = move(MOVE_STEPS, -1);
    printf("ccw %d steps in %lu ms: first %lu us, fastest %lu us, last %lu us\n", MOVE_STEPS,
           (unsigned long)ms, (unsigned long)mv.first_us, (unsigned long)mv.fastest_us, (unsigned long)mv.last_us);
    ok = ok && mv.fastest_us == interval_us(V_MAX) && mv.last_us >= 4000u;

    printf("position %ld steps\n", (long)position);
    gpio_put(ENABLE_PIN, 1);   // outputs off: no holding torque, no coil current
    printf(ok && position == 0 ? "STEPPER OK\n" : "RAMP MISSING: a move must start and end near %.0f steps/s\n", V_START);
    while (true) {
        tight_loop_contents();
    }
}
