# Checkpoint 10 bank: more questions for the tests a learner builds. With cp10.py, ten per lesson.
# Each question: (lessons, prompt, [right, wrong, wrong, wrong], why). The right option is listed first.

BANK = [
    # 118 Machine learning on a microcontroller
    ([118],
     "Which task is the best fit for a learned model rather than a hand-written rule?",
     ["Telling a worn bearing by its vibration", "Stopping a heater when it passes 90 °C",
      "Turning on a light when a button is pressed", "Raising an alarm when a battery is below 3.3 V"],
     "In a worn bearing the evidence is spread over many frequencies and differs between machines, while "
     "examples can be recorded. The others are one number against a known limit."),
    ([118],
     "Which part of a model runs on the microcontroller?",
     ["Inference with fixed weights, for every window", "Training, repeated whenever new data arrives",
      "Both, with training running at night on idle cycles", "Neither; the device sends windows to the PC"],
     "Training runs once on the PC and produces constants; the device only evaluates the fixed function, a "
     "multiply-accumulate per weight."),
    ([118],
     "A model reports how unusual a fan's vibration is, trained mostly on healthy fans. What kind of question "
     "does it answer?",
     ["Anomaly detection", "Classification", "Regression of a value", "Clustering of windows"],
     "It measures distance from normal rather than picking one of several known classes, which lets it flag "
     "faults that nobody recorded."),
    ([118],
     "Design B feeds a raw 600-value window into 32 units, design A 24 features into 16. Where does most of "
     "design B's cost come from?",
     ["Its first layer, 600 × 32 weights", "Its output layer with four classes",
      "The ReLU between its two layers", "The biases of its hidden layer"],
     "A dense network's cost is set almost entirely by its first layer, input size times width: 19 200 of "
     "design B's 19 328 multiply-accumulates. Fewer inputs is the cheapest saving."),
    ([118],
     "One second of sound at 16 000 samples per second goes raw into a dense layer of 32 units. About how much "
     "flash do the weights take in float?",
     ["About 2 MB", "About 64 kB", "About 512 kB", "About 20 MB"],
     "16 000 × 32 + 32 = 512 032 parameters × 4 bytes ≈ 2 MB, half the Pico 2's flash, which is why sound "
     "goes through a spectrogram first."),
    ([118],
     "A model is 2 % better than the best rule on the PC's random split. Should it replace the rule?",
     ["Only if it still wins on a test split without leaks", "Yes, since 2 % is a clear improvement",
      "No, because a model never beats a well-tuned rule", "Yes, once it also runs faster than the rule"],
     "The comparison must use the same honest test data for both; a leaky split can easily add more than "
     "2 %. Lesson 119 measured nine points of leakage."),
    ([118, 122],
     "A model's flash is estimated as P × 4 bytes. What does that estimate leave out?",
     ["The window and layer buffers in RAM", "The weights of the first dense layer",
      "The biases of every output unit", "The parameters of the output layer"],
     "P counts weights and biases, which go to flash. The window being filled, the one being judged and each "
     "layer's input and output need RAM, which is a separate budget."),

    # 119 Collecting and labelling data
    ([119],
     "The recorder streams 25 samples of 6 axes per frame, with a 16-byte header and a 2-byte CRC. What is the "
     "frame body size?",
     ["318 bytes", "300 bytes", "168 bytes", "316 bytes"],
     "16 + 25 × 6 × 2 + 2 = 318 bytes: each 16-bit word is 2 bytes. COBS and the delimiter add a few more "
     "on the wire."),
    ([119],
     "Frames of 321 bytes on the wire go out 4 times a second at 115 200 baud. What share of the link do they "
     "use?",
     ["About 11 %", "About 1 %", "About 28 %", "About 45 %"],
     "U = 321 × 10 × 4 ÷ 115 200 = 11.1 %: ten bits per byte on a UART with one start and one stop bit."),
    ([119],
     "Why does each frame carry a sequence number as well as a sample index?",
     ["To reveal lost frames and gaps in time separately", "To let the PC sort frames that arrive reordered",
      "To give the CRC more bytes to protect", "To tell the PC which person is recording"],
     "A gap in the sequence number shows a frame that never arrived; a jump in the sample index shows the "
     "sensor itself skipped samples. Both cut a window that would join unrelated data."),
    ([119],
     "The firmware waits until each 321-byte frame has left the UART before reading the next sample at 100 Hz. "
     "What goes wrong?",
     ["Samples come late, since a frame takes about 28 ms", "Nothing, because the FIFO holds the whole frame",
      "The CRC fails, because the UART drops bytes", "The PC misses frames, because the line is idle"],
     "321 × 10 ÷ 115 200 = 27.9 ms, almost three sample periods, while the FIFO holds 32 bytes. Feeding the "
     "UART without blocking keeps the sampling on time."),
    ([119],
     "Where should augmentation such as small rotations be applied?",
     ["To the training set only, after the split", "To all data, before splitting it",
      "To the test set, to make it harder", "To the validation set, to tune it"],
     "Augmented copies of a window are near duplicates. Made before the split, they leak into the test set; "
     "the test must stay real recordings."),
    ([119],
     "Twelve people recorded gestures. The product will be worn by strangers. How should the test set be "
     "chosen?",
     ["Whole people kept out of training", "Whole sessions kept out of training",
      "Random windows from all people", "The last minute of every recording"],
     "The question is how the model does on someone it never saw, so every window of a test person stays out "
     "of training. Session splits answer an easier question."),
    ([119],
     "What does the validation set do that the test set must not?",
     ["Choose settings such as the threshold or model size", "Train the weights a second time on more data",
      "Measure the final score reported for the product", "Replace the test set when the score is low"],
     "Settings chosen on the test set are fitted to it, so its score stops being a measurement. The validation "
     "set absorbs every choice; the test set is used once at the end."),

    # 120 Features
    ([120],
     "Gyroscope samples 2, 6, 4 and 4 °/s form a short window. What is the mean absolute step?",
     ["2 °/s", "4 °/s", "1.5 °/s", "6 °/s"],
     "Steps |6 − 2|, |4 − 6| and |4 − 4| are 4, 2 and 0, and their mean over n − 1 = 3 steps is 2 °/s."),
    ([120],
     "A band energy is 10 log10 of the summed FFT power. Band A has 100 times the power of band B. How many dB "
     "apart are they?",
     ["20 dB", "100 dB", "10 dB", "2 dB"],
     "10 × log10(100) = 20 dB. The logarithm keeps loud and quiet bands within a similar numeric range."),
    ([120],
     "Why is sound usually turned into a spectrogram rather than one spectrum of the whole second?",
     ["Its spectrum changes within the window", "An FFT cannot take 16 000 samples",
      "Spectrograms need fewer multiplications", "Microphones measure only frequencies"],
     "A spoken word moves through several sounds in a second. Band energies per short frame keep that order, "
     "which one spectrum of the whole window averages away."),
    ([120],
     "One feature ranges over thousands and another over fractions. A nearest-centroid model is trained without "
     "standardising. What happens?",
     ["The large feature dominates every distance", "Both features count equally in the distance",
      "The small feature dominates every distance", "The model refuses to train on mixed units"],
     "Squared differences of thousands swamp those of fractions, so the model effectively sees one feature. "
     "Standardising puts both on a scale of their spread."),
    ([120],
     "Band edges are written as half-open, [low, high). Why?",
     ["So no FFT bin is counted in two bands", "So the bands come out in decibels",
      "So the DC bin is always included", "So every band has the same width"],
     "A bin exactly on an edge belongs to the band above it only. Closed edges count it twice and make the "
     "C and numpy results differ."),
    ([120],
     "The device's features are tested against numpy. Which mismatch does that test catch?",
     ["Population versus sample standard deviation", "Too few training windows for one class",
      "A learning rate that is set too high", "A split that leaks sessions into the test"],
     "Dividing by n or by n − 1 gives slightly different features, which the model then sees shifted. Only a "
     "test on the same window in both places shows it."),
    ([120],
     "Why can features make a model both smaller and more accurate than raw samples?",
     ["They keep what separates classes and drop the rest", "They contain more numbers than the window itself",
      "They remove the need for any training at all", "They make every class's windows look identical"],
     "A few numbers that capture orientation, energy and speed leave the model less to learn and less noise "
     "to fit, so it needs fewer weights and generalises better."),

    # 121 Small models first
    ([121],
     "A k-NN model stores every training window. What happens to it when the training set doubles?",
     ["Its flash and arithmetic per window double", "Its flash doubles but its time stays the same",
      "Nothing, since only the neighbours are kept", "It needs half the arithmetic per window"],
     "Each prediction compares the window with every stored example, so storage and work both grow with the "
     "data. Lesson 121's k-NN needed 186 624 multiply-accumulates per window."),
    ([121],
     "Training loss falls steadily, but held-out loss rises after epoch 30. What is happening?",
     ["The model overfits the training data", "The learning rate is far too low",
      "The held-out data has wrong labels", "The model has too few parameters"],
     "The model keeps improving on what it has seen while getting worse on new data. Stopping at the held-out "
     "minimum, or a simpler model, helps."),
    ([121],
     "Loss goes up from the first steps of gradient descent and soon becomes NaN. What should change first?",
     ["Lower the learning rate", "Add more hidden units",
      "Train for more epochs", "Remove the bias terms"],
     "Each step overshoots the minimum and lands further away. A smaller step lets the loss fall; lesson 121 "
     "showed rate 0.5 diverging where 0.1 converged."),
    ([121],
     "A decision tree of depth 4 classifies a window. How much work does that take on the device?",
     ["At most 4 feature comparisons", "One multiply for each tree node",
      "One distance per training window", "A softmax over all the leaves"],
     "Each level compares one feature with a threshold and picks a branch, so the path is at most 4 compares "
     "long. The tree becomes a few nested if statements in C."),
    ([121],
     "The softmax gives probabilities 0.7, 0.2 and 0.1, and the true class is the first. What is the "
     "cross-entropy loss?",
     ["About 0.36", "About 0.70", "About 0.30", "About 1.20"],
     "L = −ln p of the true class = −ln 0.7 = 0.357. A confident right answer gives a loss near zero; a "
     "confident wrong one a large loss."),
    ([121],
     "One class has ten times more training windows than the others, and the model rarely predicts the rare "
     "ones. What helps?",
     ["Class weights in the loss", "A higher learning rate",
      "Removing the bias terms", "More epochs on the same data"],
     "Weighting each class's errors by the inverse of its frequency makes the rare classes count as much as "
     "the common one in the loss."),
    ([121],
     "Which model would you try first for a new sensor classification task?",
     ["A simple one, such as a linear model on features", "A deep CNN trained on the raw sensor window",
      "k-NN with the whole data set as its reference", "Whichever model scores best on the test set"],
     "A simple model sets a baseline quickly and cheaply, and its result shows whether a bigger model is "
     "worth its cost. Choosing on the test set leaks."),

    # 122 Neural networks in C
    ([122],
     "All weights of a network start at exactly zero. What happens in training?",
     ["Every hidden unit learns the same thing", "Training converges faster than usual",
      "The ReLU outputs become negative", "Only the biases stay at zero"],
     "With identical weights, every hidden unit gets the same gradient and stays identical to the others. "
     "Random starting weights break the symmetry."),
    ([122],
     "A 1D convolution has 4 filters of length 3 over 2 input channels and windows of 50 samples. How many "
     "multiply-accumulates does it need?",
     ["1 152", "1 200", "28", "600"],
     "M = cout × cin × k × (n − k + 1) = 4 × 2 × 3 × 48 = 1 152. Shared weights keep parameters low, but each "
     "output position still costs cin × k operations."),
    ([122],
     "Why does the gesture CNN end with a global average over time?",
     ["The output no longer depends on where the pattern sits", "It makes the network train without gradients",
      "It doubles the number of output classes", "It replaces the need for any ReLU layers"],
     "Averaging each channel over the window leaves one number per channel wherever the gesture occurred, "
     "and makes the classifier independent of the window length."),
    ([122],
     "Max pooling with p = 2 is applied to a signal of 40 values per channel. How long is the output?",
     ["20 values per channel", "38 values per channel",
      "40 values per channel", "80 values per channel"],
     "Pooling keeps the largest of each non-overlapping pair, halving the length. It cuts the arithmetic of "
     "every later layer."),
    ([122],
     "A network with a 4 kB layer buffer runs in a function called from a task with a 2 kB stack. What is the "
     "likely symptom?",
     ["Random crashes from a stack overflow", "Slightly lower accuracy than on the PC",
      "A compiler error about the array size", "The network runs, but twice as slowly"],
     "Large arrays declared inside the function live on the stack. Sizing the stack for the worst-case call "
     "chain, or making the buffers static, avoids the overflow."),
    ([122],
     "On well-chosen features, a small dense network and a CNN on the raw window reach the same accuracy. "
     "Which is the better device choice?",
     ["Usually the dense network, with far less arithmetic", "The CNN, since convolutions always generalise better",
      "The CNN, because shared weights mean less arithmetic", "Either; cost is the same for equal accuracy"],
     "Shared weights cut parameters, not arithmetic: lesson 122's CNN used 29 472 multiply-accumulates against "
     "the dense network's 448. Equal accuracy makes cost decide."),
    ([122],
     "Backpropagation computes each weight's gradient in which order?",
     ["From the output layer back towards the input", "From the input layer forward to the output",
      "In random order, one weight at a time", "All layers at once, from the final loss alone"],
     "The chain rule passes the loss's gradient back through each layer, reusing what the later layers "
     "computed, so the whole network costs about one extra pass."),

    # 123 Quantization
    ([123],
     "An int32 accumulator sums int8 × int8 products. Up to about how many inputs is it safe from overflow?",
     ["About 133 000", "About 16 000", "About 65 000", "About 2 billion"],
     "Each product is at most 127 × 127 = 16 129 in magnitude, and 2^31 ÷ 16 129 ≈ 133 000. Real layers are "
     "far below that."),
    ([123],
     "The requantization multiplies a 32-bit accumulator by a 31-bit multiplier in int32. What is the symptom?",
     ["Hidden values pinned at 0 or 127", "Scores off by one unit now and then",
      "A slight drop in accuracy at 4 bits", "Slower inference than the float model"],
     "The product needs up to 62 bits; in int32 it wraps to large values of either sign, which the clamps turn "
     "into 0 or 127. Cast to int64 before multiplying."),
    ([123],
     "Why can int8 inference be checked against numpy with == instead of a tolerance?",
     ["Integer steps give the same bits in both places", "numpy also runs on the device's own FPU",
      "int8 values are never rounded in either place", "The C compiler rounds every float to an integer"],
     "Once inputs are quantized, sums, multiplies, shifts and clamps are exact integer operations, so both "
     "sides agree bit for bit if they follow the same steps."),
    ([123],
     "Activation scales come from calibration. Which data should the calibration run use?",
     ["Training data covering the sensor's full range", "The test windows, so the scores are fair",
      "A single typical window from each class", "Random numbers spread over ±127"],
     "Calibration fixes each layer's range; values beyond it clamp. Data that misses strong movements gives "
     "scales too small for them, and test data leaks."),
    ([123],
     "A small dense network needs more RAM in int8 than in float. Why?",
     ["It keeps an int8 input copy and int32 sums", "int8 weights are copied into RAM to run",
      "The int8 code needs a larger stack frame", "int8 values are padded to 4 bytes each"],
     "The int8 path stores the quantized input and an int32 accumulator per hidden unit besides the int8 "
     "outputs. RAM savings come only with large activations."),
    ([123],
     "Why can the last layer of an int8 classifier skip requantization?",
     ["Scaling all scores equally keeps the same largest one", "The last layer has no biases to rescale",
      "Its outputs are always between 0 and 127", "The softmax works directly on int8 codes"],
     "The class is the argmax of the four int32 scores, and multiplying them all by the same positive scale "
     "does not change which is largest."),
    ([123],
     "Wokwi reports times for the int8 network. What should go into a product specification?",
     ["Cycle counts measured on the real chip", "The Wokwi times, since they are exact",
      "Lesson 118's 10 cycles per multiply-accumulate", "The time of the float version divided by 4"],
     "Wokwi has no DWT cycle counter and models timing only roughly, without the XIP cache. The DWT on a "
     "real board gives true cycles."),

    # 124 The model in the product
    ([124],
     "Samples arrive at 100 Hz and a new window is classified every 25 samples. How many inferences run per "
     "second?",
     ["4", "25", "100", "1"],
     "r = fs ÷ H = 100 ÷ 25 = 4. Each sample is seen by 4 overlapping windows of 100 samples."),
    ([124],
     "Why are a gesture detector's threshold and vote stored with the model's weights?",
     ["They were chosen on that network's probabilities", "The firmware cannot hold constants elsewhere",
      "They make the model file pass its CRC check", "They are needed to train the next model"],
     "A retrained network can be more or less confident, so its threshold must be chosen again and shipped "
     "with it as one unit."),
    ([124],
     "0.1 % of quiet windows look like a gesture, at 4 windows per second. About how many false windows is that "
     "per hour?",
     ["About 14", "About 1", "About 4", "About 144"],
     "4 × 3 600 = 14 400 windows an hour, and 0.001 × 14 400 = 14.4. A small error per window becomes "
     "noticeable per hour."),
    ([124],
     "False events appear right after the sensor is reconnected. What is the fix?",
     ["Empty the window after a gap in the stream", "Raise the threshold after every reconnect",
      "Lengthen the vote to ten windows", "Retrain with reconnects labelled as none"],
     "A window joining samples from before and after the gap contains a jump that looks like a sharp "
     "movement. Restarting the window removes it."),
    ([124],
     "The model's format number in flash differs from the one the firmware expects. What should the firmware "
     "do?",
     ["Refuse the model and keep the previous one", "Run it, since only the number differs",
      "Run it with the vote raised to be safe", "Erase the model and retrain on the device"],
     "Another format means other features, classes or sizes; reading it with the wrong layout gives "
     "nonsense. A rejected model leaves the old one in use."),
    ([124],
     "Which metric best describes a gesture detector to its users?",
     ["Missed gestures, false events per hour and delay", "Balanced accuracy per window on the test set",
      "Training loss after the last epoch", "Number of parameters in the network"],
     "Users never see windows; they notice gestures that did nothing, actions they did not ask for and the "
     "wait. Window accuracy can be 99.7 % while false events are frequent."),
    ([124, 119],
     "A team chose the detector's threshold on the same people it reports results for. What is wrong?",
     ["The reported numbers are fitted, not measured", "The threshold is too high for new people",
      "The vote length must be chosen first", "Nothing, if those people are held out of training"],
     "Settings chosen on the reporting data fit it. Choose them on validation people, then evaluate once on "
     "people used for no choice at all."),
]
