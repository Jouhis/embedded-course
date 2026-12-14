# Host unit tests (lesson 116): compiled with the PC's gcc (MinGW), not the ARM toolchain.
# Build and run:  python -I tools/build.py <this folder> --test
#           or:   ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.13)
project(host_tests C)
set(CMAKE_C_STANDARD 11)
add_compile_options(-Wall -Wextra)

# The course's third_party folder; adjust the number of ../ if you move this project.
set(THIRD_PARTY ${CMAKE_CURRENT_LIST_DIR}/../../../third_party)
add_library(unity STATIC ${THIRD_PARTY}/Unity/src/unity.c)
target_include_directories(unity PUBLIC ${THIRD_PARTY}/Unity/src)

# Code under test: plain C, no hardware access. encoder.c, profile.c and control.c would run on
# a microcontroller unchanged; motor.c is the simulated motor that stands in for the hardware.
add_library(motion STATIC src/encoder.c src/profile.c src/control.c src/motor.c src/loop.c)
target_include_directories(motion PUBLIC src)
if(NOT WIN32)
  target_link_libraries(motion m)
endif()

enable_testing()
add_executable(test_motion test/test_motion.c)
target_link_libraries(test_motion motion unity)
add_test(NAME motion COMMAND test_motion)

# The CSV printer for plotting (not a test).
add_executable(motor_sim app/motor_sim.c)
target_link_libraries(motor_sim motion)
