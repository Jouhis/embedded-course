# Checkpoint 10: Machine learning on a microcontroller (lessons 118-124). Built by build_checkpoint.py.
# Each question: (lessons, prompt, [right, wrong, wrong, wrong], why). The right option is listed first.

GOAL = """You find out which of lessons 118 to 124 have stuck: when a model beats a rule and what it costs,
    how recordings are labelled and split without leaks, how a window becomes features, which small model to
    try first, how a network runs in C, what int8 saves, and how a classifier becomes a detector in a product.
    Then you know what to go over again before Lab 7."""

SOURCES = """The facts come from the <a href="https://datasheets.raspberrypi.com/rp2350/rp2350-datasheet.pdf" target="_blank" rel="noopener">RP2350 datasheet</a>
    (Cortex-M33 instruction timing, DSP extension, XIP cache), the MPU-6000 <a href="https://cdn.sparkfun.com/datasheets/Components/General%20IC/PS-MPU-6000A.pdf" target="_blank" rel="noopener">product specification</a>
    for the sensor's ranges, and the measurements of the Part 10 projects. Each lesson lists its own sources."""


QUESTIONS = [
    # 118 Machine learning on a microcontroller
    ([118],
     "A pump must stop when its motor current exceeds 8 A. A colleague proposes training a model on "
     "logged currents instead of the limit check. What is the best reply?",
     ["Keep the limit as a rule; a model may only add warnings", "Train the model, since it learns the limit from data",
      "Replace the limit with a model trained on faults only", "Use the model and lower the limit to 6 A as a backup"],
     "One number against a known limit is exactly what a rule handles best, and a protective limit must stay "
     "readable and testable. A model can add earlier warnings above it, never replace it."),
    ([118],
     "A dense layer takes 50 inputs and has 20 outputs. How many parameters does it have?",
     ["1 020", "1 000", "70", "1 050"],
     "P = nin × nout + nout = 50 × 20 + 20 = 1 020: one weight per input and output, plus one bias per output."),
    ([118, 123],
     "A model needs 30 000 multiply-accumulates per window. At 10 cycles each on a 150 MHz core, about how long "
     "does one inference take?",
     ["2 ms", "0.2 ms", "20 ms", "4.5 ms"],
     "t = M × c ÷ fclk = 30 000 × 10 ÷ 150 MHz = 2 ms. The 10 cycles is lesson 118's cautious planning figure; "
     "lesson 123 checks it against measurements."),

    # 119 Collecting and labelling data
    ([119],
     "Windows overlap by 75 % and are split into training and test at random. The test score is 98 %. "
     "What does the score mostly measure?",
     ["How well the model recognises recordings it has seen", "How well the model works on new people",
      "How well the model works on new sessions", "How noisy the sensor was during recording"],
     "Most test windows have an overlapping neighbour from the same session in training, so the test leaks. "
     "Splitting by session or by person removes that path; in lesson 119 it cost nine points."),
    ([119],
     "A window starts in the middle of a marked flick and ends after it. What label does it get?",
     ["None: it is left out of the data", "Flick, since part of the gesture is in it",
      "None, the class for windows without a gesture", "Flick, but with a weight of one half"],
     "A window that cuts a gesture is neither a clean example of the gesture nor of no gesture, so it is left "
     "out. A whole gesture gives its label; no gesture at all gives 'none'."),
    ([119, 124],
     "A data set has 9 000 'none' windows and 1 000 gesture windows. A model that always answers 'none' scores "
     "90 % plain accuracy. What is its balanced accuracy over the two classes?",
     ["50 %", "90 %", "10 %", "0 %"],
     "Balanced accuracy averages the recall of each class: 100 % for 'none' and 0 % for gestures, so 50 %. "
     "It exposes a model that ignores the rare class."),

    # 120 Features
    ([120],
     "A band is worn on the wrist. Which time-domain feature of the accelerometer mostly tells how the band is "
     "oriented, rather than how it moves?",
     ["The mean value of each axis", "The standard deviation of each axis",
      "The mean absolute step of each axis", "The range, max − min, of each axis"],
     "Gravity adds a constant 1 g split over the axes by the band's angle, which shows up in the mean. The "
     "spread, range and step describe the motion around it."),
    ([120],
     "The device computes acceleration in g, while the training script used raw sensor words. The C tests "
     "pass on their own inputs. What happens on the device?",
     ["The standardised features are far off and the answers poor", "Nothing, because standardising removes the units",
      "The model is slower but gives the same answers", "Only the gyroscope features are affected"],
     "Standardising uses the training set's mean and spread, in raw words; features in g are 16 384 times "
     "smaller, so every z-score is wrong. The device must compute features exactly as training did."),
    ([120],
     "Where do the mean and spread used to standardise the features come from?",
     ["The training set only, shipped with the weights", "The test set, so the scores are fair",
      "Each window, computed again on the device", "All the data, including validation and test"],
     "The constants are part of the model: computed on training data, frozen, and used unchanged for "
     "validation, test and the device. Using test data leaks; per-window constants erase the information."),

    # 121 Small models first
    ([121],
     "A class 'shake' appears in two separate clouds in feature space, fast and slow shakes. Which model is most "
     "likely to struggle with it?",
     ["Nearest centroid", "k nearest neighbours", "A decision tree", "A two-layer network"],
     "The nearest centroid keeps one mean per class, which lands between the two clouds, near neither. Models "
     "that can draw several regions per class handle it."),
    ([121],
     "Scores of 1000, 998 and 990 go into a softmax written as exp(s) ÷ Σ exp(s) in float. What happens?",
     ["exp(1000) overflows and the result is NaN", "The probabilities come out exactly as expected",
      "All three classes get the same probability", "The smallest score becomes a negative value"],
     "exp(1000) is far beyond float's range. Subtracting the largest score first gives exp(0), exp(−2) and "
     "exp(−10), the same probabilities without overflow."),
    ([121],
     "An anomaly score is trained on healthy fans only. How is its alarm threshold chosen?",
     ["From the scores of held-out healthy units", "From the scores of the faulty units in the test",
      "As the mean of healthy and faulty scores", "As 1.0, the score of an average window"],
     "Faults nobody recorded cannot set the threshold. It is placed so that only a small, chosen share of new "
     "healthy windows exceed it, and faults are then expected to land above."),

    # 122 Neural networks in C
    ([122],
     "A network of two dense layers has no ReLU between them. What can it represent?",
     ["Only what a single dense layer can", "More than a single layer, if it is wide",
      "Any function, given enough hidden units", "Nothing, since its outputs are always zero"],
     "Two linear layers multiply out to one linear map, W2(W1x + b1) + b2. The nonlinearity between layers "
     "is what makes depth add anything."),
    ([122],
     "A 1D convolution has 6 input channels, 8 filters of length 5, and windows of 100 samples. How many "
     "parameters does it have?",
     ["248", "240", "4 608", "38"],
     "P = cout × (cin × k + 1) = 8 × (6 × 5 + 1) = 248. The filters are shared along the window, so the "
     "window length does not appear; it sets the arithmetic instead."),
    ([122],
     "The C network gives other answers than numpy, though every layer passes its test by hand. What is the "
     "most likely cause?",
     ["The weight order differs between export and C", "The C compiler rounds float sums differently",
      "The ReLU should be applied after the last layer", "The biases must be stored as integers in C"],
     "Each layer is correct, so the data between them is wrong: weights written row by row but read column "
     "by column, or channels and time swapped. Exporting with the layout the C loop reads fixes it."),

    # 123 Quantization
    ([123],
     "A layer's weights lie between −0.5 and 0.8. With symmetric int8 quantization, what is the scale?",
     ["0.8 ÷ 127", "1.3 ÷ 255", "0.5 ÷ 127", "0.8 ÷ 128"],
     "The scale maps the largest magnitude onto 127, so no weight is clipped and zero stays exactly zero: "
     "S = 0.8 ÷ 127 = 0.0063."),
    ([123],
     "A model has 19 200 int8 weights and 36 int32 biases. How much flash do they take?",
     ["19 344 bytes", "19 236 bytes", "77 376 bytes", "76 944 bytes"],
     "19 200 × 1 + 36 × 4 = 19 344 bytes, about a quarter of the float size. The int32 biases are the only "
     "parameters that do not shrink."),
    ([123],
     "Plain C int8 inference runs no faster than float on the Pico 2's Cortex-M33. What makes int8 faster?",
     ["DSP instructions doing two multiply-accumulates at once", "Compiling with -O0 so loads are not reordered",
      "Storing the int8 weights in RAM as int32 values", "Turning off the FPU so integers get all cycles"],
     "The compiler turns the plain loop into two byte loads and one multiply-accumulate per weight. SMLAD "
     "multiplies and adds two 16-bit pairs per instruction, which is what optimised kernels use."),

    # 124 The model in the product
    ([124],
     "A detector fires on every window whose gesture probability exceeds the threshold. What does the user "
     "notice?",
     ["Each gesture triggers several actions", "Gestures are missed more often than before",
      "The response comes later after each gesture", "Nothing, since each window is classified correctly"],
     "A gesture stays inside the 1 s window for several hops, so several windows report it. A refractory "
     "period turns them into one event."),
    ([124],
     "Probabilities are averaged over the last 3 windows at a 0.25 s hop, threshold 0.7. A gesture's window "
     "probability jumps from 0 to 1. How much later does the event come than with no averaging?",
     ["0.5 s, two hops", "0.25 s, one hop", "0.75 s, three hops", "No later at all"],
     "The average goes 1/3, 2/3, 1, so it first reaches 0.7 in the third window, two hops after a single "
     "window would have. Smoothing costs delay."),
    ([124],
     "A detector produced no false event in 10 hours of everyday recordings. What can you claim at 95 % "
     "confidence?",
     ["Fewer than about 0.3 false events per hour", "No false events will ever occur in use",
      "Fewer than about 0.1 false events per hour", "Fewer than 1 false event in 10 hours"],
     "By the rule of three, zero events in T hours bounds the rate below about 3 ÷ T = 0.3 per hour. Proving a "
     "lower rate takes longer recordings."),
]
