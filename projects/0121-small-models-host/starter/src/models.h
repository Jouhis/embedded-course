/* Small models in C (lesson 121): the arithmetic that runs on the device once numpy has trained
 * the model. The trained numbers come from a generated header (test/models_data.h here). */
#ifndef MODELS_H
#define MODELS_H

/* Nearest centroid: the class whose mean feature vector is closest (squared distance). */
int centroid_classify(const float *x, const float *centroids, int classes, int features);

/* Linear scores s[c] = b[c] + sum_i w[c][i] * x[i], as used by logistic regression. */
void linear_scores(const float *x, const float *w, const float *b, int classes, int features,
                   float *scores);

/* Index of the largest value; ties go to the lower index. */
int argmax(const float *v, int n);

/* Turns scores into probabilities that add up to 1, in place, without overflowing expf(). */
void softmax(float *v, int n);

/* Anomaly score: the mean of z^2 over the features, z = (x - mean) / scale. */
float anomaly_score(const float *x, const float *mean, const float *scale, int features);

#endif
