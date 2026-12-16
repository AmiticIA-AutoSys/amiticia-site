import { expect, test } from "@playwright/test";
import { BR_HOST, brUrl, getAs } from "./fixtures";

test.describe("amiticia.com.br/privacidade", () => {
  test("the prerendered page carries every section, the opt-out and the contact, before any script", async ({ request, isMobile }) => {
    test.skip(!isMobile, "HTML is viewport-independent: run once");
    const html = await (await getAs(request, BR_HOST, "/privacidade")).text();
    for (const h2 of ["Para não receber mais", "O que guardamos e de onde vem", "Seus direitos", "Quem responde e como falar conosco"]) {
      expect(html).toContain(h2);
    }
    expect(html).toContain('href="mailto:contato@amiticia.com.br"');
    expect(html).toContain("Agora não");
  });

  test("the Brazilian home's footer links to it", async ({ page }) => {
    await page.goto(brUrl("/"), { waitUntil: "networkidle" });
    await page.getByRole("contentinfo").getByRole("link", { name: "Privacidade" }).click();
    await expect(page).toHaveURL(brUrl("/privacidade"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Seus dados com a AmiticIA");
  });
});
