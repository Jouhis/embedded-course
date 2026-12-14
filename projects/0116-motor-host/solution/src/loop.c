#include <math.h>
#include "control.h"
#include "encoder.h"
#include "loop.h"
#include "motor.h"
#include "profile.h"

move_cfg_t move_default(void) {
    /* Speed PI placed so the speed loop answers in about 10 ms (lesson 116, worked example):
       kp = tau / (kv * 0.01) = 0.1, ki = 1 / (kv * 0.01) = 2. Position gain 20 /s, five times slower. */
    move_cfg_t c = { .kpos = 20.0f, .kp = 0.1f, .ki = 2.0f, .feedforward = 2, .load = 0.0f };
    return c;
}

move_metrics_t run_move(const move_cfg_t *cfg, move_trace_fn trace) {
    motor_t motor;
    motor_init(&motor, SIM_KV, SIM_TAU, SIM_CPR, 65000u);   /* start near the wrap on purpose */
    motor.load = cfg->load;

    enc_t enc;
    enc_init(&enc);
    enc_update(&enc, motor_counter(&motor));

    profile_t prof;
    profile_init(&prof, SIM_DIST, SIM_VMAX, SIM_AMAX);

    motion_ctrl_t ctrl;
    motion_init(&ctrl, cfg->kpos, cfg->kp, cfg->ki, cfg->feedforward >= 1 ? SIM_KV : 0.0f,
                cfg->feedforward >= 2 ? SIM_TAU : 0.0f, SIM_DT);

    move_metrics_t m = {0};
    int steps = (int)((profile_duration(&prof) + SIM_TAIL_S) / SIM_DT);
    float pos = 0.0f;
    for (int i = 1; i <= steps; i++) {
        float t = i * SIM_DT;
        float pos_ref, vel_ref, acc_ref;
        profile_at(&prof, t, &pos_ref, &vel_ref, &acc_ref);

        int32_t delta = enc_update(&enc, motor_counter(&motor));
        float vel = enc_speed_rps(delta, SIM_CPR, SIM_DT);
        pos = (float)enc.pos / SIM_CPR;

        float duty = motion_update(&ctrl, pos_ref, vel_ref, acc_ref, pos, vel);
        motor_step(&motor, duty, SIM_DT);

        float follow = fabsf(pos_ref - pos);
        if (follow > m.max_follow) m.max_follow = follow;
        if (fabsf(duty) > m.max_duty) m.max_duty = fabsf(duty);
        if (trace) trace(t, pos_ref, vel_ref, pos, vel, duty);
    }
    m.final_err = fabsf(SIM_DIST - pos);
    return m;
}
