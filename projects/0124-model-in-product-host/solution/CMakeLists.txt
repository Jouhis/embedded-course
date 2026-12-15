# Host unit tests (lesson 82 onward): compiled with the PC's gcc (MinGW), not the ARM toolchain.
# Build and run:  python tools/build.py <this folder>   then   build/test_stream.exe
#           or:   ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.13)
project(host_tests C)
set(CMAKE_C_STANDARD 11)
add_compile_options(-Wall -Wextra)

# The course's third_party folder; adjust the number of ../ if you move this project.
set(THIRD_PARTY ${CMAKE_CURRENT_LIST_DIR}/../../../third_party)
add_library(unity STATIC ${THIRD_PARTY}/Unity/src/unity.c)
target_include_directories(unity PUBLIC ${THIRD_PARTY}/Unity/src)

# Code under test: plain C with no hardware access. The model comes from ../model, which
# host/stream.py export writes and starter and solution share.
add_library(stream STATIC src/stream.c src/features.c src/fft.c src/nn.c)
target_include_directories(stream PUBLIC src ${CMAKE_CURRENT_LIST_DIR}/../model)
if(NOT WIN32)
  target_link_libraries(stream m)
endif()

enable_testing()
add_executable(test_stream test/test_stream.c)
target_link_libraries(test_stream stream unity)
add_test(NAME stream COMMAND test_stream)
