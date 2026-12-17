# Tam giác ABC với trực tâm H, trọng tâm G, tâm ngoại tiếp O.
# Chứng minh H, G, O thẳng hàng (đường thẳng Euler).
A = (1.5, 6); B = (0, 0); C = (8, 0)
polygon A B C
H = orthocenter A B C
G = centroid A B C
O = circumcenter A B C
c = circumcircle A B C
seg H O dashed
dot H G O
check collinear H G O
