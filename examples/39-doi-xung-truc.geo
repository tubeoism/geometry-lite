# Lớp 8: Vẽ tam giác A'B'C' đối xứng với tam giác ABC qua đường thẳng d.
P = (0, -0.4); Q = (0, 4)
A = (-1.2, 3.2); B = (-3.4, 0.6); C = (-0.5, 1.2)
polygon A B C
map A B C to A' B' C' reflect over P Q
line P Q dashed
hide P Q
label Q "d"
seg A A' dashed
H = intersect A A' P Q
hide H
mark right A H Q
mark equal A H H A'
check congruent A B C A' B' C'
check perp A A' P Q
