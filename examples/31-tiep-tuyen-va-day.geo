# Lớp 9: Góc tạo bởi tiếp tuyến Ax và dây cung AB bằng góc nội tiếp ACB chắn cung AB.
O = (0, 0)
c = circle center O radius 3
A = on c angle 270
B = on c angle 20
C = on c angle 140
x = (4, -3); x' = (-3.5, -3)
seg x' x
polygon A B C
seg O A dashed
mark angle x A B
mark angle A C B
dot O
check equalangle x A B A C B
