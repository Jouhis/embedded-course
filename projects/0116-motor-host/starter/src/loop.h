/* One move in closed loop: profile, controller, encoder and motor together (lesson 116).
 * Shared by the host tests and app/motor_sim.c, which prints the trace as CSV.
 */
#ifndef LOOP_H
#define LOOP_H

#define SIM_KV      50.0f     /* motor: rev/s at full duty (3000 rpm), illustrative */
#define SIM_TAU     0.05f     /* motor: mechanical time constant, s */
#define SIM_CPR     2048.0f   /* encoder: 512 lines, four counts per line */
#define SIM_DT      0.001f    /* control period: 1 kHz */
#define SIM_DIST    10.0f     /* the move, rev */
#define SIM_VMAX    20.0f     /* rev/s */
#define SIM_AMAX    100.0f    /* rev/s^2 */
#define SIM_TAIL_S  0.3f      /* time simulated after the profile ends */

typedef struct {
    float kpos, kp, ki;   /* controller gains */
    int   feedforward;    /* 0: PI only; 1: feedforward from the speed; 2: from speed and acceleration */
    float load;           /* constant load on the motor, as a duty */
} move_cfg_t;

typedef struct {
    float max_follow;     /* largest |reference - measured position| during the move, rev */
    float final_err;      /* |target - position| at the end, rev */
    float max_duty;       /* largest |duty| used */
} move_metrics_t;

typedef void (*move_trace_fn)(float t, float pos_ref, float vel_ref, float pos, float vel, float duty);

move_cfg_t     move_default(void);
move_metrics_t run_move(const move_cfg_t *cfg, move_trace_fn trace);

#endif
