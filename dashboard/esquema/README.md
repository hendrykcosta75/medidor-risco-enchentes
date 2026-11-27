# Figura 3D do circuito

`circuito.html` é a fonte da figura da aba Esquema. Ela usa o motor do
[Colorfigures](https://april-zhu.com/colorfigures) (April Zhu, licença MIT), que
não fica no repositório: a página publicada é `public/esquema/circuito.html`,
com o motor já embutido. A licença do Colorfigures está em
`public/esquema/LICENSE-colorfigures.txt`.

Para mudar a figura:

1. Baixem a skill do Colorfigures e copiem `assets/core.js` para esta pasta
   (só para editar; o `core.js` não vai para o git).
2. Abram `circuito.html` no navegador. `?montado=1` pula a montagem,
   `?faixa=4` acende um LED, `?free=1&yaw=200` gira a câmera.
3. Gerem a página publicada:

   ```bash
   python3 caminho/da/skill/scripts/build.py esquema/circuito.html public/esquema/circuito.html
   ```

As medidas estão em milímetros e seguem a montagem real: Uno, protoboard de 830
furos com o trilho de GND dividido, HC-SR04 no D9/D10, módulo da chuva no A0,
buzzer no D8 e os seis LEDs do D7 ao D2 com resistores de 330 Ω.
