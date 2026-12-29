import { describe, expect, it } from "vitest";
import { ehSemPatrimonio, separarNumeros } from "@/lib/patrimonio";

describe("números de patrimônio", () => {
  it("separa vários números sem quebrar o /S", () => {
    expect(separarNumeros("77000000090009 / 9900002 / 77000000090010")).toEqual([
      "77000000090009",
      "9900002",
      "77000000090010",
    ]);
    expect(separarNumeros("009903/S")).toEqual(["009903/S"]);
    expect(separarNumeros("770000000090002 / 009901")).toEqual(["770000000090002", "009901"]);
  });

  it("reconhece SEM PATRIMÔNIO em várias grafias", () => {
    expect(ehSemPatrimonio("SEM PATRIMÔNIO")).toBe(true);
    expect(ehSemPatrimonio("sem patrimonio")).toBe(true);
    expect(ehSemPatrimonio("77000000090001")).toBe(false);
  });
});
