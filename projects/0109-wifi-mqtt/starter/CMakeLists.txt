cmake_minimum_required(VERSION 3.13)
set(PICO_BOARD pico2_w)
# Wokwi runs the .elf directly, so the UF2 converter (picotool) is not needed.
set(PICO_NO_PICOTOOL 1)
include($ENV{PICO_SDK_PATH}/external/pico_sdk_import.cmake)
project(blink C CXX ASM)
set(CMAKE_C_STANDARD 11)
pico_sdk_init()

add_executable(blink main.c)
target_include_directories(blink PRIVATE ${CMAKE_CURRENT_LIST_DIR})   # lwipopts.h
# The CYW43 Wi-Fi driver with lwIP polled from a background interrupt, and lwIP's MQTT client.
target_link_libraries(blink pico_stdlib pico_cyw43_arch_lwip_threadsafe_background pico_lwip_mqtt pico_rand)
pico_enable_stdio_uart(blink 1)
pico_enable_stdio_usb(blink 0)
