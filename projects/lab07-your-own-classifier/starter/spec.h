/* Lab 7: the written specification your classifier must meet. Write it before you train, from
 * what the product needs, not from what the model happens to reach. main.c checks every line. */
#ifndef SPEC_H
#define SPEC_H

/* TODO(learner): write your spec for the data you chose (motion, vibration or sound): set SPEC_KIND
 * to it and give every limit a number your product needs. The values below are an example for
 * gestures on a wristband, so the starter builds. */
#define SPEC_KIND             "motion"  /* the data the spec was written for (LAB_KIND_NAME) */
#define SPEC_MIN_ACC_X10      950       /* held-out balanced accuracy, int8, in 0.1 %: 95.0 % */
#define SPEC_MAX_TIME_US      2000      /* one inference: features and network, at most 2 ms */
#define SPEC_MAX_FLASH_BYTES  4096      /* the model's tables in flash */
#define SPEC_MAX_RAM_BYTES    4096      /* window, features and layer buffers in RAM */

#endif /* SPEC_H */
