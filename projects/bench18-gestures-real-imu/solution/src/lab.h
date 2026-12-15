/* Lab 7: one window of raw sensor words in, one class out, with the model of model/model_data.h.
 * The same code serves motion, vibration and sound; LAB_KIND in the header picks the features. */
#ifndef LAB_H
#define LAB_H

#include <stdint.h>
#include "model_data.h"

/* Features, standardisation, int8 network and argmax for one window of LAB_WINDOW x LAB_AXES
 * words, exactly as host/lab7.py does it. Returns the class number, 0 .. LAB_CLASSES - 1. */
int lab_classify(const int16_t (*window)[LAB_AXES]);

/* What the classifier needs, in bytes: the model's tables in flash, and in RAM the window a real
 * sensor would fill plus every buffer the features and the network use. */
/* The standardised features of the last window, LAB_FEATURES of them (for diagnosis). */
const float *lab_last_features(void);

unsigned lab_flash_bytes(void);
unsigned lab_ram_bytes(void);

#endif /* LAB_H */
