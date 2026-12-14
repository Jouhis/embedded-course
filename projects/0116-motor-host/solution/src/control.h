/* Cascaded position and speed control with feedforward (lesson 116).
 *
 *   speed command = vel_ref + kpos * (pos_ref - pos)             outer loop: position, P
 *   duty          = (speed command + tau * acc_ref) / kv          feedforward from the motor model
 *                 + kp * e + integral                            inner loop: speed, PI
 *
 * where e = speed command - measured speed. The feedforward is the duty the model says gives the
 * commanded speed and acceleration, so the PI only corrects what the model gets wrong.
 */
#ifndef CONTROL_H
#define CONTROL_H

typedef struct {
    float kpos;       /* position gain: rev/s of speed command per rev of position error */
    float kp, ki;     /* speed PI: duty per rev/s, duty per rev */
    float kv;         /* motor speed at full duty, rev/s: feedforward duty = speed / kv; 0 turns it off */
    float tau;        /* motor time constant, s: acceleration feedforward tau * acc / kv; 0 turns it off */
    float dt;         /* control period, s */
    float integral;   /* PI integral, clamped to [-1, 1] */
} motion_ctrl_t;

void  motion_init(motion_ctrl_t *c, float kpos, float kp, float ki, float kv, float tau, float dt);
float motion_update(motion_ctrl_t *c, float pos_ref, float vel_ref, float acc_ref, float pos, float vel);

#endif
