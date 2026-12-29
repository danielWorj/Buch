import { alpha, createTheme } from "@mui/material/styles";

/** Thème inspiré de Sneat : violet #696cff, Public Sans, cartes à ombre douce. */
export const C = {
  primary: "#696cff",
  success: "#71dd37",
  info: "#03c3ec",
  warning: "#ffab00",
  error: "#ff3e1d",
  secondary: "#8592a3",
  blue: "#2f80ed",
  heading: "#566a7f",
  body: "#697a8d",
  muted: "#a1acb8",
  border: "#d9dee3",
  borderLight: "#eceef1",
  bg: "#f5f5f9",
};

export const SHADOW = "0 2px 6px 0 rgba(67,89,113,.12)";

export const theme = createTheme({
  palette: {
    primary: { main: C.primary, contrastText: "#fff" },
    secondary: { main: C.secondary },
    success: { main: C.success, contrastText: "#fff" },
    info: { main: C.info, contrastText: "#fff" },
    warning: { main: C.warning, contrastText: "#fff" },
    error: { main: C.error },
    background: { default: C.bg, paper: "#fff" },
    text: { primary: C.body, secondary: C.muted },
    divider: C.borderLight,
  },
  shape: { borderRadius: 6 },
  typography: {
    fontFamily: '"Public Sans", system-ui, sans-serif',
    fontSize: 14,
    h4: { fontWeight: 600, color: C.heading, fontSize: "1.5rem" },
    h5: { fontWeight: 600, color: C.heading, fontSize: "1.125rem" },
    h6: { fontWeight: 600, color: C.heading, fontSize: "1rem" },
    subtitle2: { fontWeight: 600, color: C.heading },
    button: { textTransform: "none", fontWeight: 500 },
    overline: { fontWeight: 500, letterSpacing: ".4px", lineHeight: 1.6, color: C.heading },
  },
  components: {
    MuiCssBaseline: { styleOverrides: { body: { backgroundColor: C.bg } } },
    MuiPaper: { styleOverrides: { rounded: { borderRadius: 8 }, elevation1: { boxShadow: SHADOW } } },
    MuiCard: { defaultProps: { elevation: 1 } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 6, padding: "7px 18px" },
        containedPrimary: { boxShadow: `0 2px 4px ${alpha(C.primary, 0.4)}` },
        sizeSmall: { padding: "4px 12px" },
      },
    },
    MuiOutlinedInput: { styleOverrides: { root: { backgroundColor: "#fff" } } },
    MuiTableCell: {
      styleOverrides: {
        head: { fontSize: 12, textTransform: "uppercase", letterSpacing: ".5px", fontWeight: 600, color: C.heading },
        root: { borderColor: C.borderLight },
      },
    },
    MuiDialogTitle: { styleOverrides: { root: { color: C.heading, fontWeight: 600 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
  },
});

/** Fond teinté façon « bg-label » de Sneat. */
export const tint = (color: string, a = 0.16) => ({ bgcolor: alpha(color, a), color });
