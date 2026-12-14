/* Position and speed from a quadrature encoder's 16-bit counter (lesson 116).
 *
 * The timer counts four edges per encoder line in encoder mode 3 (lesson 73) and wraps at 65 536.
 * enc_update() is called once per control period with the counter's value, extends it to a
 * 32-bit position and returns the counts moved since the last call.
 */
#ifndef ENCODER_H
#define ENCODER_H

#include <stdbool.h>
#include <stdint.h>

typedef struct {
    uint16_t last;    /* counter value at the previous update */
    int32_t  pos;     /* position in counts since enc_init, no wrap */
    bool     first;   /* true until the first update */
} enc_t;

void    enc_init(enc_t *e);
int32_t enc_update(enc_t *e, uint16_t counter);                 /* counts moved since the last update */
float   enc_speed_rps(int32_t delta, float cpr, float dt);       /* counts in one period to rev/s */

#endif
