import { Ajuda } from "../ajuda/Ajuda";

// Módulo desligado pela conta admin BMS: a tela fica no menu, mas mostra este aviso no lugar do conteúdo.
export function EmAtualizacao({ tela }: { tela: { titulo: string } }) {
  return (
    <>
      <div className="topo">
        <div>
          <h1>
            {tela.titulo} <Ajuda id="geral.em-atualizacao" />
          </h1>
          <div className="sub">Em atualização</div>
        </div>
      </div>
      <div className="cartao" style={{ maxWidth: 640 }}>
        <h2>Esta tela está em atualização</h2>
        <p style={{ margin: 0 }}>
          Estamos preparando esta parte do painel. Ela volta a funcionar assim que a atualização terminar. Enquanto isso, siga usando as
          outras telas do menu normalmente.
        </p>
      </div>
    </>
  );
}
