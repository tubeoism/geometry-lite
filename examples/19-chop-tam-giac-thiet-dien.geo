# Hình chóp S.ABC có SA vuông góc với đáy, đáy ABC có BC = 5, CA = 6, AB = 7.
# M, N là trung điểm SB, SC; mặt phẳng (MNP) với P trên AB cắt hình chóp theo thiết diện.
base A B C sides 5 6 7
pyramid S A B C height 7 over A
M = midpoint S B
N = midpoint S C
P = on A B 1/3
section M N P light
mark right S A B
dot M N P
check perpplane S A A B C
check parallelplane M N A B C
