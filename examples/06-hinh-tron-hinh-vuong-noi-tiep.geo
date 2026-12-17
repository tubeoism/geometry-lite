# Hình tròn tâm O bán kính 5 cm, hình vuông ABCD nội tiếp. Tính phần tô.
O = (0, 0)
A = (0, 5); B = (5, 0); C = (0, -5); D = (-5, 0)
c = circle center O radius 5
polygon A B C D
seg A C dashed; seg B D dashed
fill circle c minus A B C D gray
dot O
label O B "5 cm"
check oncircle A c
