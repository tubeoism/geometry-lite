# Trong mặt phẳng Oxy cho A(1; 1), B(4; 3), C(5; -1). Tìm D để ABDC là hình bình hành.
axes -1 9 -2 5 numbers
A = (1, 1); B = (4, 3); C = (5, -1); D = (8, 1)
vec A B
vec A C
seg B D dashed; seg C D dashed
dot A B C D
