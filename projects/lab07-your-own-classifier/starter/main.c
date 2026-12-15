/* Lab 7: your own classifier on the Pico 2. The firmware replays windows recorded from held-out
 * people, fans or speakers (model/model_data.h) through the same classifier a live sensor would
 * feed, checks its answers against numpy's, measures time, flash and RAM, and checks every line of
 * the written specification in spec.h. */
// EXPECT: LAB7 OK
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include "pico/stdlib.h"
#include "lab.h"
#include "spec.h"

#define REPS 5                 /* each window is timed this many times */

static int failed = 0;

static void check(const char *what, long value, long limit, int at_least, const char *unit) {
    int ok = at_least ? value >= limit : value <= limit;
    printf("  %-28s %8ld %-3s  spec %s %ld %s  %s\n", what, value, unit, at_least ? ">=" : "<=", limit, unit,
           ok ? "PASS" : "FAIL");
    failed += !ok;
}

int main(void) {
    stdio_init_all();
    sleep_ms(200);
    printf("\nLAB7 %s: %d classes, %d features, network %d -> %d -> %d, %d test windows\n", LAB_KIND_NAME,
           LAB_CLASSES, LAB_FEATURES, LAB_FEATURES, LAB_HIDDEN, LAB_CLASSES, NTEST);

    int agree = 0, right = 0;
    uint64_t total_us = 0;
    for (int i = 0; i < NTEST; i++) {
        int c = 0;
        uint64_t t0 = time_us_64();
        for (int r = 0; r < REPS; r++) {
            c = lab_classify(TEST_WINDOWS[i]);
        }
        total_us += time_us_64() - t0;
        agree += c == TEST_HOST_CLASS[i];
        right += c == TEST_LABEL[i];
        printf("  window %2d  true %-10s device %-10s %s\n", i, LAB_CLASS_NAMES[TEST_LABEL[i]], LAB_CLASS_NAMES[c],
               c == TEST_HOST_CLASS[i] ? "" : "(numpy differs)");
    }
    long time_us = (long)(total_us / (uint64_t)(NTEST * REPS));

    printf("replayed windows: %d of %d right, %d of %d as numpy\n", right, NTEST, agree, NTEST);
    printf("spec check (%s):\n", SPEC_KIND);
    if (strcmp(SPEC_KIND, LAB_KIND_NAME) != 0) {
        printf("  the spec is for %s, the model for %s  FAIL\n", SPEC_KIND, LAB_KIND_NAME);
        failed++;
    }
    check("held-out accuracy x10 (PC)", HOST_ACC_INT8_X10, SPEC_MIN_ACC_X10, 1, "");
    check("answers equal to numpy", agree, NTEST, 1, "");
    check("time per inference", time_us, SPEC_MAX_TIME_US, 0, "us");
    check("model flash", (long)lab_flash_bytes(), SPEC_MAX_FLASH_BYTES, 0, "B");
    check("RAM for one inference", (long)lab_ram_bytes(), SPEC_MAX_RAM_BYTES, 0, "B");
    if (failed) {
        printf("LAB7 FAILED: %d spec line(s)\n", failed);
    } else {
        printf("LAB7 OK\n");
    }
    while (true) {
        sleep_ms(1000);
    }
}
