import type { APIRoute } from 'astro';
import { getVaultData } from '../lib/vault';
import { generateGedcom } from '../lib/gedcom';

export const GET: APIRoute = () => {
  const vault = getVaultData();
  const gedcom = generateGedcom(vault);

  return new Response(gedcom, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="Arbol_De_Benito_Montoya.ged"',
    },
  });
};
