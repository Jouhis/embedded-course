# 0119 IMU recorder on the Pico 2: the MPU6050 and its pull-ups as in 0061 (MPU rotated 180 so
# its pins face down and SDA, SCL and GND rise straight from GP4, GP5 and GND.2; 3V3 comes over
# the top in one lane at y-50). The mark button sits left of the Pico level with GP15: 2.r
# takes GP15 straight across, 1.r drops into GND.4 just above, so nothing crosses.
MX = -200   # MPU left edge; pins: VCC MX+7.6, GND MX+17.2, SCL MX+26.8, SDA MX+36.4
POS = {'pico': (0, 0), 'imu': (MX, -35.2, 180), 'rsda': (-59.35, -16, 90), 'rscl': (-79.35, -16, 90),
       'btn1': (-100, 163.15)}
ROUTES = {
    ('pico:3V3', 'imu:VCC'): ['x85', 'y-50', f'x{MX - 15}', 'y35'],
    ('pico:GND.2', 'imu:GND'): [f'x{MX + 17.2}'],
    ('pico:GP4', 'imu:SDA'): [f'x{MX + 36.4}'],
    ('pico:GP5', 'imu:SCL'): [f'x{MX + 26.8}'],
    ('pico:3V3', 'rsda:1'): ['x85', 'y-50', 'x-30'],
    ('rsda:2', 'pico:GP4'): ['y60.85'],
    ('pico:3V3', 'rscl:1'): ['x85', 'y-50', 'x-50'],
    ('rscl:2', 'pico:GP5'): ['y70.45'],
    ('pico:GP15', 'btn1:2.r'): [],
    ('btn1:1.r', 'pico:GND.4'): ['x-15'],
}
