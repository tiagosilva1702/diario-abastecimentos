# Diário de abastecimentos: desenho

## Para que serve
Saber quanto se gasta de verdade com combustível, a partir dos abastecimentos registrados e não de estimativas. (O motivo é uma leitura da conversa, a confirmar.)

## O que o app faz
- **Registrar abastecimento:** data, quilometragem do painel, combustível (gasolina ou etanol), litros, valor total e se encheu o tanque. O preço por litro é calculado.
- **Resumo:** gasto do mês, consumo médio (km/l), custo por km e gráfico de gasto dos últimos 12 meses.
- **Etanol ou gasolina:** compara o custo por km de cada um no seu carro. Com o preço do dia digitado, indica qual compensa.
- **Calculadora de viagem:** distância, ida ou ida e volta, número de pessoas e pedágio. Usa o consumo medido, que pode ser ajustado.
- **Histórico:** lista com editar e excluir.
- **Cópia de segurança:** exportar e importar um arquivo, para não perder os dados ou levá-los a outro aparelho.

## Regras de cálculo
- O consumo real é medido entre dois tanques cheios: km rodados divididos pelos litros abastecidos depois do primeiro, incluindo os parciais.
- A comparação entre combustíveis só usa trechos em que o tanque cheio inicial e os parciais são do mesmo combustível. É uma aproximação, por causa da sobra no tanque.
- Antes de haver dois tanques cheios, o app mostra os gastos e avisa que ainda não há consumo calculado.
- Quilometragem fora de ordem em relação às datas, valores zerados ou negativos são recusados, com explicação.

## Fora do escopo
Cadastro e login, sincronização entre aparelhos, preços de postos buscados na internet, mapas e mais de um veículo.

## Como é feito (escolhas minhas)
- Uma página em HTML, CSS e JavaScript, em português, pensada primeiro para celular. Sem servidor e sem instalar bibliotecas.
- Dados salvos no próprio navegador.
- Cálculos separados da tela, com testes automáticos.
- Nesta etapa o app roda no computador. Publicar em um endereço para abrir no celular é um passo à parte, só se você pedir.

## Caminhos considerados
1. **Calculadora de viagem:** a mais simples, mas de uso ocasional.
2. **Diário de abastecimentos (escolhido):** mede o gasto real; depende de registrar os abastecimentos.
3. **Comparador de rotina:** ajuda a decidir o meio de transporte, mas se apoia em estimativas.

A ideia 2 foi a escolhida, incorporando a calculadora de viagem da ideia 1.
