cmake_minimum_required(VERSION 3.13)
# The Pico 2 (RP2350), the board of Part 10.
set(PICO_BOARD pico2)
# Wokwi runs the .elf directly, so the UF2 converter (picotool) is not needed.
set(PICO_NO_PICOTOOL 1)
include($ENV{PICO_SDK_PATH}/external/pico_sdk_import.cmake)
project(imu_recorder C CXX ASM)
set(CMAKE_C_STANDARD 11)
pico_sdk_init()

add_executable(imu_recorder main.c src/frame.c src/cobs.c src/crc16.c)
target_include_directories(imu_recorder PRIVATE src)
target_link_libraries(imu_recorder pico_stdlib hardware_i2c)
# Text and frames share UART0 (GP0/GP1): Wokwi's serial monitor, forwarded to TCP port 4000.
pico_enable_stdio_uart(imu_recorder 1)
pico_enable_stdio_usb(imu_recorder 0)
