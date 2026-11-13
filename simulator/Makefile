# Build the firmware simulator:  make        -> ./lamp_sim
# Run it:                         SIM_PORT=8081 ./lamp_sim
CXX ?= c++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra -Wno-unused-parameter
lamp_sim: sim_main.cpp mocks/*.h ../firmware/prism_lamp/*.ino ../firmware/prism_lamp/*.h
	$(CXX) $(CXXFLAGS) -Imocks -x c++ sim_main.cpp -o $@
clean:
	rm -f lamp_sim
.PHONY: clean
