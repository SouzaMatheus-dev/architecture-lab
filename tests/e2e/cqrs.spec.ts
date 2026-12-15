import { expect, test } from "@playwright/test";

test("abre o CQRS no modelo compartilhado e mostra a consulta na mesma linha", async ({ page }) => {
  await page.goto("/patterns/cqrs");
  await expect(page.getByRole("heading", { level: 1, name: "CQRS" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Como ler a simulação" })).toBeVisible();
  const contrast = page.locator(".contrast");
  await expect(contrast.getByRole("article").filter({ hasText: "Problema" })).toHaveAttribute(
    "aria-current",
    "true",
  );

  await page.getByRole("button", { name: "Próxima etapa" }).click();
  await expect(page.getByText("Etapa 1 de")).toBeVisible();
  await expect(page.getByText("Ana pede a aprovação do pedido 1042.")).toBeVisible();
  await page.getByRole("button", { name: "Reiniciar" }).click();
  await expect(page.getByText("Pronta para iniciar")).toBeVisible();
  await page.getByRole("button", { name: "Iniciar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pausar" })).toBeEnabled();
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect(page.getByRole("button", { name: "Iniciar", exact: true })).toBeEnabled();
});

test("separa comando e consulta no mesmo banco", async ({ page }) => {
  await page.goto("/patterns/cqrs");
  await page.locator("label.choice", { hasText: "CQRS no mesmo banco" }).click();
  const contrast = page.locator(".contrast");
  await expect(
    contrast.getByRole("article").filter({ hasText: "O que queremos melhorar" }),
  ).toHaveAttribute("aria-current", "true");
  await expect(page.getByText("O resumo entra na mesma transação")).toBeVisible();
  await page.getByRole("button", { name: "Próxima etapa" }).click();
  await expect(page.getByText("Etapa 1 de")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copiar SameDatabase.cs" })).toBeVisible();
});

test("mostra a leitura antiga e a falha do projetor parado", async ({ page }) => {
  await page.goto("/patterns/cqrs");
  await page.locator("label.choice", { hasText: "CQRS com projeção" }).click();
  await expect(page.getByText("pode deixar a consulta atrás da escrita")).toBeVisible();

  const next = page.getByRole("button", { name: "Próxima etapa" });
  for (let step = 0; step < 5; step += 1) {
    await next.click();
  }
  await expect(
    page.getByText("A consulta devolve Pendente v1. A escrita já está Aprovado v2."),
  ).toBeVisible();

  await page.locator("label.choice", { hasText: "Projetor parado" }).click();
  await expect(page.getByText("Pronta para iniciar")).toBeVisible();
  await next.click();
  await expect(page.getByText("O broker não obtém resposta do projetor.")).toBeVisible();
});

test("o catálogo marca o CQRS como disponível e mantém o Event Sourcing planejado", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Abrir o CQRS" })).toBeVisible();
  await page.goto("/patterns");
  await page.getByRole("link", { name: /CQRS/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "CQRS" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Simulação do padrão" })).toBeVisible();
  await expect(page.getByText("Este módulo ainda não tem simulação.")).toHaveCount(0);

  await page.goto("/patterns/event-sourcing");
  await expect(page.getByText("Este módulo ainda não tem simulação.")).toBeVisible();
});
