# Host unit tests (lesson 117): compiled with the PC's gcc (MinGW), not the ARM toolchain.
# Build and run:  python tools/build.py <this folder>   --test
#           or:   ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.13)
project(host_tests C)
set(CMAKE_C_STANDARD 11)
add_compile_options(-Wall -Wextra)

# The course's third_party folder; adjust the number of ../ if you move this project.
set(THIRD_PARTY ${CMAKE_CURRENT_LIST_DIR}/../../../third_party)
add_library(unity STATIC ${THIRD_PARTY}/Unity/src/unity.c)
target_include_directories(unity PUBLIC ${THIRD_PARTY}/Unity/src)

# Code under test: plain C with no hardware access. The Pico 2 project 0117-fft-pico2 uses the same fft.c.
add_library(fft STATIC src/fft.c)
target_include_directories(fft PUBLIC src)
if(NOT WIN32)
  target_link_libraries(fft m)
endif()

enable_testing()
add_executable(test_fft test/test_fft.c)
target_link_libraries(test_fft fft unity)
add_test(NAME fft COMMAND test_fft)
