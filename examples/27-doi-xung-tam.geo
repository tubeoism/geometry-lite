# Lớp 8: Tam giác ABC, M là trung điểm BC, D đối xứng với A qua M. Chứng minh ABDC là hình bình hành.
A = (1.5, 4.5); B = (0, 0); C = (7, 0)
polygon A B C
M = midpoint B C
D = reflect A over M
seg A D
seg B D dashed; seg C D dashed
mark equal A M, M D
mark equal B M, M C 2
dot M
check parallel A B C D
check parallel A C B D
