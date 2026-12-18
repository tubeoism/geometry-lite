# Mặt phẳng (Q): x + y − 3 = 0 song song với trục Oz; mặt phẳng (R): z = 2 song song với (Oxy).
axes3 4 4.5 3.5
Q = plane "x + y − 3 = 0" box 0 3 0 3 0 3 hatch
R = plane "z = 2" box 0 3 0 3.5 0 3 light
D = (3, 0, 2); E = (0, 3, 2)
seg D E thick
check onplane D Q
check onplane D R
