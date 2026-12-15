"use client";
import { createTheme, CssBaseline, ThemeProvider } from "@mui/material";
import { fontSizes } from "@/lib/typography";
const theme = createTheme({
  palette: {
    primary: { main: "#146b5d", dark: "#0b4b42", contrastText: "#fff" },
    secondary: { main: "#b88345" },
    background: { default: "#f5f6f3", paper: "#fff" },
    text: { primary: "#182e2a", secondary: "#697b75" },
    divider: "#e4e9e4",
  },
  typography: {
    fontFamily: "Inter, Arial, sans-serif",
    fontSize: fontSizes.body,
    h1: {
      fontSize: fontSizes.hero,
      fontWeight: 700,
      lineHeight: 1.15,
      letterSpacing: "-.04em",
    },
    h2: {
      fontSize: fontSizes.display,
      fontWeight: 700,
      lineHeight: 1.2,
      letterSpacing: "-.03em",
    },
    h3: {
      fontSize: fontSizes.page,
      fontWeight: 700,
      lineHeight: 1.25,
      letterSpacing: "-.025em",
    },
    h4: {
      fontSize: fontSizes.page,
      fontWeight: 700,
      lineHeight: 1.25,
      letterSpacing: "-.025em",
    },
    h5: {
      fontSize: fontSizes.dialog,
      fontWeight: 700,
      lineHeight: 1.35,
      letterSpacing: "-.02em",
    },
    h6: { fontSize: fontSizes.title, fontWeight: 700, lineHeight: 1.4 },
    body1: { fontSize: fontSizes.body, lineHeight: 1.65 },
    body2: { fontSize: fontSizes.body, lineHeight: 1.65 },
    subtitle1: {
      fontSize: fontSizes.section,
      fontWeight: 600,
      lineHeight: 1.5,
    },
    subtitle2: { fontSize: fontSizes.body, fontWeight: 600, lineHeight: 1.5 },
    caption: { fontSize: fontSizes.caption, lineHeight: 1.5 },
    overline: {
      fontSize: fontSizes.caption,
      fontWeight: 600,
      lineHeight: 1.5,
      letterSpacing: ".08em",
    },
    button: {
      fontSize: fontSizes.body,
      textTransform: "none",
      fontWeight: 600,
    },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 8, padding: "10px 18px" } },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { outlined: { borderColor: "#e4e9e4" } },
    },
    MuiTextField: { defaultProps: { size: "small", fullWidth: true } },
    MuiInputBase: { styleOverrides: { root: { fontSize: fontSizes.body } } },
    MuiInputLabel: { styleOverrides: { root: { fontSize: fontSizes.body } } },
    MuiFormHelperText: {
      styleOverrides: { root: { fontSize: fontSizes.caption } },
    },
    MuiDialog: {
      defaultProps: { scroll: "paper" },
      styleOverrides: {
        container: { alignItems: "center", justifyContent: "center" },
        paper: {
          margin: 16,
          maxHeight: "calc(100dvh - 32px)",
          overflow: "hidden",
          borderRadius: 16,
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { flexShrink: 0, padding: "24px" } },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: { minHeight: 0, overflowY: "auto", padding: "24px" },
      },
    },
    MuiDialogActions: {
      styleOverrides: { root: { flexShrink: 0, padding: "16px 24px" } },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          color: "#697b75",
          fontSize: fontSizes.caption,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: ".8px",
          backgroundColor: "#fafbf9",
        },
        root: { borderBottom: "1px solid #edf0eb", padding: "17px 20px" },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 6, fontWeight: 600, fontSize: fontSizes.caption },
      },
    },
  },
});
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
