/* A DC motor with an encoder, for the host tests (lesson 116). Illustrative numbers, not a
 * particular motor:
 *
 *   d(speed)/dt = (kv * (duty - load) - speed) / tau
 *
 * duty is -1..1 (the H-bridge of lesson 60 driven by PWM), kv the speed at full duty with no
 * load, tau the mechanical time constant, and load a constant opposing torque expressed as the
 * duty it takes to cancel it. The encoder counter is the position times cpr, wrapped to 16 bits.
 */
#ifndef MOTOR_H
#define MOTOR_H

#include <stdint.h>

typedef struct {
    float speed;    /* rev/s */
    float pos;      /* rev */
    float kv;       /* rev/s at full duty */
    float tau;      /* s */
    float load;     /* opposing load as a duty, 0..1 */
    float cpr;      /* encoder counts per revolution (four per line) */
    uint16_t start; /* counter value at position 0 */
} motor_t;

void     motor_init(motor_t *m, float kv, float tau, float cpr, uint16_t start);
void     motor_step(motor_t *m, float duty, float dt);
uint16_t motor_counter(const motor_t *m);   /* what the timer's CNT register would read */

#endif
