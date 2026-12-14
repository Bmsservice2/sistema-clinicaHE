import { describe, expect, it } from "vitest";
import { distancia, normalizar, pontuar, pontuarVarios } from "./busca.js";

describe("busca que tolera erros", () => {
  it("ignora acentos e maiúsculas", () => {
    expect(normalizar("NATÁLIA  Conceição")).toBe("natalia conceicao");
    expect(pontuar("Natalia", "Natália Souza")).toBe(0);
    expect(pontuar("natália", "NATALIA SOUZA")).toBe(0);
  });
  it("acha pelo começo do nome e por várias palavras em qualquer ordem", () => {
    expect(pontuar("nat", "Natália Souza")).toBe(0);
    expect(pontuar("souza nat", "Natália Souza")).toBe(0);
  });
  it("aceita pequenos erros de letra", () => {
    expect(distancia("natlaia", "natalia")).toBe(1);
    expect(pontuar("Natlaia", "Natália")).toBe(1);
    expect(pontuar("Fernado", "Fernando Lima")).toBe(1);
    expect(pontuar("Mariana Alvez", "Mariana Alves")).toBe(1);
    expect(pontuar("Jõao", "João")).toBe(0);
  });
  it("não confunde nomes diferentes", () => {
    expect(pontuar("Ana", "Bruna")).toBeNull();
    expect(pontuar("Carla", "Marcos")).toBeNull();
    expect(pontuar("Natalia", "Fernanda Castro")).toBeNull();
    expect(pontuar("Ana Souza", "Ana Lima")).toBeNull();
  });
  it("palavra curta precisa estar certa", () => {
    expect(pontuar("Ane", "Ana")).toBeNull();
  });
  it("pega a melhor entre vários nomes", () => {
    expect(pontuarVarios("Natalia", [null, "Nathalia", "Paciente"])).toBe(1);
  });
});
