import * as React from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Divider from "@mui/material/Divider";
import ListSubheader from "@mui/material/ListSubheader";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import MenuIcon from "@mui/icons-material/Menu";
import Check from "@mui/icons-material/Check";
import { MONO } from "./theme";

export type MenuEntry =
  | { label: string; icon?: React.ReactNode; shortcut?: string; disabled?: boolean; checked?: boolean; onClick: () => void }
  | { divider: true }
  | { header: string };

export interface MenuSpec {
  label: string;
  items: MenuEntry[];
}

function renderItems(items: MenuEntry[], close: () => void, keyPrefix: string): React.ReactNode[] {
  return items.map((entry, index) => {
    const key = `${keyPrefix}-${index}`;
    if ("divider" in entry) {
      return <Divider key={key} />;
    }
    if ("header" in entry) {
      return (
        <ListSubheader key={key} sx={{ lineHeight: "32px" }}>
          {entry.header}
        </ListSubheader>
      );
    }
    const hasIcon = entry.icon !== undefined;
    const hasChecked = entry.checked !== undefined;
    return (
      <MenuItem
        key={key}
        disabled={entry.disabled ?? false}
        onClick={() => {
          close();
          entry.onClick();
        }}
        role={hasChecked ? "menuitemradio" : undefined}
        aria-checked={hasChecked ? entry.checked : undefined}
      >
        {(hasIcon || hasChecked) && (
          <ListItemIcon>
            {hasIcon ? entry.icon : hasChecked && entry.checked ? <Check fontSize="small" /> : null}
          </ListItemIcon>
        )}
        <ListItemText>{entry.label}</ListItemText>
        {entry.shortcut && (
          <Typography variant="body2" sx={{ ml: 4, color: "text.secondary", fontFamily: MONO, fontSize: 12 }}>
            {entry.shortcut}
          </Typography>
        )}
      </MenuItem>
    );
  });
}

export function MenuBar(props: { menus: MenuSpec[] }) {
  const buttonsRef = React.useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = React.useState<{ index: number; anchor: HTMLElement } | null>(null);
  const [compact, setCompact] = React.useState<HTMLElement | null>(null);

  const handleToggle = (index: number, anchor: HTMLElement) => {
    setOpen((prev) => {
      if (prev?.index === index) return null;
      return { index, anchor };
    });
  };

  const handleClose = () => setOpen(null);

  const handleKeyDown = (event: React.KeyboardEvent, currentIndex: number) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const nextIndex = (currentIndex + 1) % props.menus.length;
      const button = buttonsRef.current[nextIndex];
      if (button) {
        setOpen({ index: nextIndex, anchor: button });
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prevIndex = (currentIndex - 1 + props.menus.length) % props.menus.length;
      const button = buttonsRef.current[prevIndex];
      if (button) {
        setOpen({ index: prevIndex, anchor: button });
      }
    }
  };

  return (
    <React.Fragment>
      <Box component="nav" aria-label="Menu bar" sx={{ display: { xs: "none", sm: "flex" }, gap: 0.5 }}>
        {props.menus.map((menu, index) => (
          <Button
            key={index}
            size="small"
            color="inherit"
            id={`menubar-${index}`}
            aria-haspopup="menu"
            aria-expanded={open?.index === index}
            aria-controls={open?.index === index ? `menubar-menu-${index}` : undefined}
            sx={{ textTransform: "none", minWidth: 0, px: 1.25, fontWeight: 500 }}
            onClick={() => {
              const button = buttonsRef.current[index];
              if (button) handleToggle(index, button);
            }}
            onMouseEnter={() => {
              if (open !== null) {
                const button = buttonsRef.current[index];
                if (button) setOpen({ index, anchor: button });
              }
            }}
            ref={(el) => {
              buttonsRef.current[index] = el;
            }}
          >
            {menu.label}
          </Button>
        ))}
      </Box>

      <IconButton
        aria-label="Menu"
        sx={{ display: { sm: "none" } }}
        onClick={(e) => setCompact(e.currentTarget)}
      >
        <MenuIcon />
      </IconButton>

      {open && (
        <Menu
          key={open.index} // remount so focus moves into the newly opened menu
          id={`menubar-menu-${open.index}`}
          anchorEl={open.anchor}
          open={true}
          onClose={handleClose}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          transformOrigin={{ vertical: "top", horizontal: "left" }}
          slotProps={{ list: { "aria-labelledby": `menubar-${open.index}`, dense: true } }}
          onKeyDown={(e) => handleKeyDown(e, open.index)}
        >
          {renderItems(props.menus[open.index]!.items, handleClose, `menu-${open.index}`)}
        </Menu>
      )}

      <Menu
        anchorEl={compact}
        open={Boolean(compact)}
        onClose={() => setCompact(null)}
        slotProps={{ list: { dense: true } }}
        sx={{ "& .MuiPaper-root": { maxHeight: "80vh" } }}
      >
        {/* Flat children: MUI menus do not navigate into fragments. */}
        {props.menus.flatMap((menu, index) => [
          <ListSubheader key={`compact-${index}`}>{menu.label}</ListSubheader>,
          ...renderItems(menu.items, () => setCompact(null), `compact-${index}`),
        ])}
      </Menu>
    </React.Fragment>
  );
}
