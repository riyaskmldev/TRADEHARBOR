import Link from "@/components/link";
import { Button, Stack, Typography } from "@mui/material";
export default function NotFound() {
  return (
    <Stack
      spacing={2}
      sx={{
        alignItems: "center",
        justifyContent: "center",
        minHeight: "80vh",
        p: 3,
      }}
    >
      <Typography variant="h4">This record isn’t available</Typography>
      <Typography color="text.secondary">
        It may belong to another branch or no longer be accessible.
      </Typography>
      <Button component={Link} href="/" variant="contained">
        Back to workspace
      </Button>
    </Stack>
  );
}
