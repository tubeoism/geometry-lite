# Mặt cầu (S): x² + y² + z² − 2x − 4y − 4z + 5 = 0 có tâm I(1; 2; 2), bán kính 2.
axes3 3.5 5 5
s = sphere "x² + y² + z² − 2x − 4y − 4z + 5 = 0" center I
dot I
coordlines I
A = (1, 2, 4)
seg I A
dot A
check onsphere A s
