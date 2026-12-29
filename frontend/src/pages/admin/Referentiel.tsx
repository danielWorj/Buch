import AddRounded from "@mui/icons-material/AddRounded";
import DeleteOutlineRounded from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlined from "@mui/icons-material/EditOutlined";
import {
  Box,
  Button,
  Card,
  Checkbox,
  FormControlLabel,
  FormGroup,
  IconButton,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useMemo, useState, type ReactNode } from "react";
import { api } from "../../api";
import { BesoinFaculte } from "../../components/AdminLayout";
import { useToast } from "../../components/PublicLayout";
import { Etiquette, PageTitle, Vide } from "../../components/ui";
import { useAction, useReferentielAdmin, useTitre } from "../../hooks";
import { C } from "../../theme";
import type { Referentiel as Ref } from "../../types";
import { Confirmer, FormDialog } from "./common";

type Cle = "departements" | "filieres" | "niveaux" | "matieres" | "enseignants";
type Valeurs = Record<string, unknown>;

interface Champ {
  nom: string;
  label: string;
  requis?: boolean;
  type?: "texte" | "nombre" | "select" | "cases" | "actif";
  options?: (ref: Ref) => { id: number; label: string }[];
  aide?: string;
}

interface Onglet {
  cle: Cle;
  titre: string;
  singulier: string;
  colonnes: { label: string; valeur: (x: Valeurs, ref: Ref) => ReactNode }[];
  champs: Champ[];
  vide: (ref: Ref) => Valeurs;
  aide: string;
}

const nomDep = (ref: Ref, id: unknown) => ref.departements.find((d) => d.id === id)?.nom ?? "—";

const ONGLETS: Onglet[] = [
  {
    cle: "departements",
    titre: "Départements",
    singulier: "département",
    aide: "Les départements regroupent les filières et les enseignants.",
    colonnes: [
      { label: "Nom", valeur: (x) => x.nom as string },
      { label: "Code", valeur: (x) => (x.code as string) || "—" },
    ],
    champs: [
      { nom: "nom", label: "Nom", requis: true },
      { nom: "code", label: "Code (ex. INFO)" },
    ],
    vide: () => ({ nom: "", code: "" }),
  },
  {
    cle: "filieres",
    titre: "Filières",
    singulier: "filière",
    aide: "Une filière appartient à un seul département.",
    colonnes: [
      { label: "Nom", valeur: (x) => x.nom as string },
      { label: "Code", valeur: (x) => (x.code as string) || "—" },
      { label: "Département", valeur: (x, ref) => nomDep(ref, x.departement_id) },
    ],
    champs: [
      { nom: "departement_id", label: "Département", requis: true, type: "select", options: (r) => r.departements.map((d) => ({ id: d.id, label: d.nom })) },
      { nom: "nom", label: "Nom", requis: true },
      { nom: "code", label: "Code (ex. GL)" },
    ],
    vide: (r) => ({ departement_id: r.departements[0]?.id ?? "", nom: "", code: "" }),
  },
  {
    cle: "niveaux",
    titre: "Niveaux",
    singulier: "niveau",
    aide: "L'ordre détermine l'affichage dans les filtres (L1, L2, L3, M1…).",
    colonnes: [
      { label: "Code", valeur: (x) => <b>{x.code as string}</b> },
      { label: "Libellé", valeur: (x) => (x.libelle as string) || "—" },
      { label: "Ordre", valeur: (x) => x.ordre as number },
    ],
    champs: [
      { nom: "code", label: "Code (ex. L1)", requis: true },
      { nom: "libelle", label: "Libellé (ex. Licence 1)" },
      { nom: "ordre", label: "Ordre", type: "nombre" },
    ],
    vide: (r) => ({ code: "", libelle: "", ordre: r.niveaux.length + 1 }),
  },
  {
    cle: "matieres",
    titre: "Matières",
    singulier: "matière",
    aide: "Une matière est rattachée à une filière et un niveau. L'enseignant se choisit à chaque dépôt (par année).",
    colonnes: [
      { label: "Code", valeur: (x) => <b>{x.code as string}</b> },
      { label: "Intitulé", valeur: (x) => x.intitule as string },
      { label: "Filière", valeur: (x, r) => r.filieres.find((f) => f.id === x.filiere_id)?.nom ?? "—" },
      { label: "Niveau", valeur: (x, r) => r.niveaux.find((n) => n.id === x.niveau_id)?.code ?? "—" },
      { label: "Semestre", valeur: (x) => (x.semestre as string) || "—" },
    ],
    champs: [
      { nom: "filiere_id", label: "Filière", requis: true, type: "select", options: (r) => r.filieres.map((f) => ({ id: f.id, label: `${f.nom} (${nomDep(r, f.departement_id)})` })) },
      { nom: "niveau_id", label: "Niveau", requis: true, type: "select", options: (r) => r.niveaux.map((n) => ({ id: n.id, label: n.code })) },
      { nom: "code", label: "Code (ex. INF201)", requis: true },
      { nom: "intitule", label: "Intitulé", requis: true },
      { nom: "semestre", label: "Semestre (ex. S3)" },
    ],
    vide: (r) => ({ filiere_id: r.filieres[0]?.id ?? "", niveau_id: r.niveaux[0]?.id ?? "", code: "", intitule: "", semestre: "" }),
  },
  {
    cle: "enseignants",
    titre: "Enseignants",
    singulier: "enseignant",
    aide: "Un enseignant peut intervenir dans plusieurs départements. Désactivez plutôt que supprimer un enseignant qui a des épreuves.",
    colonnes: [
      { label: "Nom", valeur: (x) => x.nom as string },
      { label: "Départements", valeur: (x, r) => (x.departement_ids as number[]).map((id) => nomDep(r, id)).join(", ") },
      { label: "État", valeur: (x) => (x.actif === false ? <Etiquette color={C.muted}>Inactif</Etiquette> : <Etiquette color={C.success}>Actif</Etiquette>) },
    ],
    champs: [
      { nom: "nom", label: "Nom complet (ex. Dr NGO Marie)", requis: true },
      { nom: "departement_ids", label: "Départements", requis: true, type: "cases", options: (r) => r.departements.map((d) => ({ id: d.id, label: d.nom })) },
      { nom: "actif", label: "Actif (proposé dans les formulaires)", type: "actif" },
    ],
    vide: () => ({ nom: "", departement_ids: [], actif: true }),
  },
];

function Formulaire({ onglet, referentiel: ref, valeurs, setValeurs }: { onglet: Onglet; referentiel: Ref; valeurs: Valeurs; setValeurs: (v: Valeurs) => void }) {
  const maj = (nom: string, v: unknown) => setValeurs({ ...valeurs, [nom]: v });
  return (
    <>
      {onglet.champs.map((c) => {
        const label = c.label + (c.requis ? " *" : "");
        if (c.type === "select")
          return (
            <TextField key={c.nom} select size="small" label={label} value={valeurs[c.nom] ?? ""} onChange={(e) => maj(c.nom, Number(e.target.value))}>
              {c.options!(ref).map((o) => (
                <MenuItem key={o.id} value={o.id}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          );
        if (c.type === "cases") {
          const sel = (valeurs[c.nom] as number[]) ?? [];
          return (
            <Box key={c.nom}>
              <Typography variant="subtitle2" mb={0.5}>
                {label}
              </Typography>
              <FormGroup row>
                {c.options!(ref).map((o) => (
                  <FormControlLabel
                    key={o.id}
                    label={o.label}
                    control={<Checkbox size="small" checked={sel.includes(o.id)} onChange={(e) => maj(c.nom, e.target.checked ? [...sel, o.id] : sel.filter((i) => i !== o.id))} />}
                  />
                ))}
              </FormGroup>
            </Box>
          );
        }
        if (c.type === "actif") return <FormControlLabel key={c.nom} control={<Switch checked={valeurs[c.nom] !== false} onChange={(e) => maj(c.nom, e.target.checked)} />} label={c.label} />;
        return (
          <TextField
            key={c.nom}
            size="small"
            label={label}
            type={c.type === "nombre" ? "number" : "text"}
            value={valeurs[c.nom] ?? ""}
            onChange={(e) => maj(c.nom, c.type === "nombre" ? Number(e.target.value) : e.target.value)}
          />
        );
      })}
    </>
  );
}

const feminin = (o: Onglet) => o.cle === "filieres" || o.cle === "matieres";
const nettoyer =(v: Valeurs) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === "" ? null : x]));

export default function Referentiel() {
  useTitre("Référentiel");
  const toast = useToast();
  const ref = useReferentielAdmin().data;
  const [i, setI] = useState(0);
  const [filtre, setFiltre] = useState("");
  const [edition, setEdition] = useState<{ id: number | null; valeurs: Valeurs } | null>(null);
  const [suppr, setSuppr] = useState<Valeurs | null>(null);
  const onglet = ONGLETS[i];

  const enregistrer = useAction((e: { id: number | null; valeurs: Valeurs }) =>
    api(`/api/admin/${onglet.cle}${e.id ? `/${e.id}` : ""}`, { method: e.id ? "PATCH" : "POST", json: nettoyer(e.valeurs) }),
  );
  const supprimer = useAction((id: number) => api(`/api/admin/${onglet.cle}/${id}`, { method: "DELETE" }));

  const lignes = useMemo(() => {
    const l = (ref?.[onglet.cle] ?? []) as unknown as Valeurs[];
    const q = filtre.trim().toLowerCase();
    return q ? l.filter((x) => JSON.stringify(x).toLowerCase().includes(q)) : l;
  }, [ref, onglet.cle, filtre]);

  const valide = edition && onglet.champs.every((c) => !c.requis || (Array.isArray(edition.valeurs[c.nom]) ? (edition.valeurs[c.nom] as unknown[]).length > 0 : edition.valeurs[c.nom] !== "" && edition.valeurs[c.nom] != null));

  return (
    <BesoinFaculte>
      <>
        <PageTitle
          avant="Configuration"
          titre="Référentiel de la faculté"
          actions={
            ref && (
              <Button variant="contained" startIcon={<AddRounded />} onClick={() => setEdition({ id: null, valeurs: onglet.vide(ref) })}>
                {feminin(onglet) ? "Nouvelle" : "Nouveau"} {onglet.singulier}
              </Button>
            )
          }
        />
        <Card>
          <Tabs value={i} onChange={(_, v) => { setI(v); setFiltre(""); }} variant="scrollable" sx={{ px: 2, borderBottom: `1px solid ${C.borderLight}` }}>
            {ONGLETS.map((o) => (
              <Tab key={o.cle} label={`${o.titre} (${ref?.[o.cle].length ?? 0})`} />
            ))}
          </Tabs>
          <Stack direction={{ xs: "column", sm: "row" }} gap={2} alignItems={{ sm: "center" }} sx={{ px: 3, py: 2 }}>
            <Typography variant="body2" color="text.secondary" flex={1}>
              {onglet.aide}
            </Typography>
            <TextField size="small" placeholder="Filtrer…" value={filtre} onChange={(e) => setFiltre(e.target.value)} sx={{ minWidth: 220 }} />
          </Stack>
          {ref && lignes.length === 0 ? (
            <Vide icon={<AddRounded />} titre={`${feminin(onglet) ? "Aucune" : "Aucun"} ${onglet.singulier}`} />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {onglet.colonnes.map((c) => (
                      <TableCell key={c.label}>{c.label}</TableCell>
                    ))}
                    <TableCell align="right" />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {ref &&
                    lignes.map((x) => (
                      <TableRow key={x.id as number} hover>
                        {onglet.colonnes.map((c) => (
                          <TableCell key={c.label}>{c.valeur(x, ref)}</TableCell>
                        ))}
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          <IconButton size="small" aria-label="Modifier" onClick={() => setEdition({ id: x.id as number, valeurs: Object.fromEntries(onglet.champs.map((c) => [c.nom, x[c.nom] ?? (c.type === "cases" ? [] : "")])) })}>
                            <EditOutlined fontSize="small" />
                          </IconButton>
                          <IconButton size="small" aria-label="Supprimer" onClick={() => setSuppr(x)}>
                            <DeleteOutlineRounded fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
        {edition && ref && (
          <FormDialog
            titre={edition.id ? `Modifier : ${onglet.singulier}` : `${feminin(onglet) ? "Nouvelle" : "Nouveau"} ${onglet.singulier}`}
            ouvert
            onClose={() => setEdition(null)}
            desactive={!valide}
            onValider={() => enregistrer.mutateAsync(edition).then(() => toast("Référentiel mis à jour"))}
          >
            <Formulaire onglet={onglet} referentiel={ref} valeurs={edition.valeurs} setValeurs={(v) => setEdition({ ...edition, valeurs: v })} />
          </FormDialog>
        )}
        <Confirmer
          ouvert={!!suppr}
          titre={`Supprimer : ${onglet.singulier} ?`}
          texte={`« ${(suppr?.nom ?? suppr?.intitule ?? suppr?.code ?? "") as string} » sera supprimé. La suppression est refusée s'il est encore utilisé.`}
          action="Supprimer"
          danger
          onClose={() => setSuppr(null)}
          onConfirmer={() => supprimer.mutateAsync(suppr!.id as number).then(() => toast("Supprimé"))}
        />
      </>
    </BesoinFaculte>
  );
}
