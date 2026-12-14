/* Prints one move as CSV for a plot (lesson 116). Not a test.
 *   build/motor_sim            the default: speed and acceleration feedforward
 *   build/motor_sim vff        speed feedforward only
 *   build/motor_sim noff       feedforward off
 *   build/motor_sim load       a load of 0.2 duty
 */
#include <stdio.h>
#include <string.h>
#include "loop.h"

static void print_row(float t, float pos_ref, float vel_ref, float pos, float vel, float duty) {
    printf("%.3f,%.4f,%.3f,%.4f,%.3f,%.3f\n", t, pos_ref, vel_ref, pos, vel, duty);
}

int main(int argc, char **argv) {
    move_cfg_t cfg = move_default();
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "noff") == 0) cfg.feedforward = 0;
        if (strcmp(argv[i], "vff") == 0) cfg.feedforward = 1;
        if (strcmp(argv[i], "load") == 0) cfg.load = 0.2f;
    }
    printf("t,pos_ref,vel_ref,pos,vel,duty\n");
    move_metrics_t m = run_move(&cfg, print_row);
    fprintf(stderr, "max following error %.4f rev, final error %.4f rev, max duty %.2f\n",
            m.max_follow, m.final_err, m.max_duty);
    return 0;
}
