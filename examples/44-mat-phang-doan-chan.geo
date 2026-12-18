# Mặt phẳng (P): x/2 + y/3 + z/2 = 1 cắt ba trục tại A, B, C (phương trình đoạn chắn).
axes3 3 4 3
P = plane "x/2 + y/3 + z/2 = 1"
A = (2, 0, 0); B = (0, 3, 0); C = (0, 0, 2)
dot A B C
H = projplane O P
seg O H dashed
check onplane A P
check onplane B P
check onplane C P
check perpplane O H P
