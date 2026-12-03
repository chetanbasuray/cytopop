import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableRow, Typography } from "@mui/material";
import { BINDINGS, keyLabel, type Binding } from "./shortcuts";
import { MONO } from "./theme";

export function ShortcutsDialog(props: { open: boolean; onClose: () => void }) {
  const grouped = new Map<string, Binding[]>();
  for (const b of BINDINGS) {
    if (!grouped.has(b.label)) grouped.set(b.label, []);
    grouped.get(b.label)!.push(b);
  }

  return (
    <Dialog open={props.open} onClose={props.onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Keyboard shortcuts</DialogTitle>
      <DialogContent>
        <Table size="small">
          <TableBody>
          {Array.from(grouped.entries()).map(([label, bindings]) => (
            <TableRow key={label}>
              <TableCell>{label}</TableCell>
              <TableCell align="right">
                {bindings.map((b, i) => (
                  <Box component="span" key={i} sx={{ display: "inline-flex", alignItems: "center" }}>
                    {i > 0 && <Box component="span" sx={{ mx: 1, color: "text.secondary" }}>or</Box>}
                    <Box
                      component="kbd"
                      sx={{ fontFamily: MONO, fontSize: 12, px: 0.75, py: 0.25, border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "action.hover" }}
                    >
                      {keyLabel(b)}
                    </Box>
                  </Box>
                ))}
              </TableCell>
            </TableRow>
          ))}
          </TableBody>
        </Table>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Single-key shortcuts work when no text field, menu or dialog has focus.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
