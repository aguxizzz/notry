# notry-mcp

MCP server for managing loteos and lots with local images and filling in the lots the
editor auto-detects on a plano. The editor stores each
detected polygon as a draft on notry-back; this server lets an assistant (Claude Code) read
those drafts next to the loteo's real lots and turn them into lots with names, prices and sizes
that follow the rest of the plano.

Node, `@modelcontextprotocol/sdk` over stdio, and the notry-back REST API. No database access
of its own: everything goes through the same endpoints and permissions as the apps.

## Tools

- `list_loteos`: loteos the account can see.
- `create_loteo`: creates a loteo from its name, with optional local `panorama_path` and
  `plano_path` (absolute paths to JPG, PNG, WebP or GIF), slug and location. Run first
  with the default `dry_run: true` to check the inputs and show the detected panorama
  dimensions. Set `dry_run: false` to upload both originals and their thumbnails and
  save the loteo. If an upload fails, the loteo is never created. Files already uploaded
  before an error can remain in storage.
- `update_loteo` edits the name, slug or location and can replace the panorama or plano
  from a local path. It previews by default and applies only the supplied changes with
  `dry_run: false`. For an older loteo with panorama coordinates and missing dimensions,
  pass the original image size as `previous_panorama_dimensions: { width, height }`.
  To upload loading-screen photos, pass `loading_gallery: { photos: [{ path, caption }] }`.
  The paths are absolute and captions are optional. It appends by default, up to six photos
  total. Use `mode: "replace"` to replace the gallery, or replace with `photos: []` to
  clear the loteo gallery and fall back to its project's gallery.
- `delete_loteo` previews the target and the number of lots that will be deleted. After
  confirming the deletion, pass the exact current name as `confirm_name` with
  `dry_run: false`. Deletion also removes associated drafts and points of interest.
- `list_pending_lots`: drafts of a loteo, with centroid, bbox and plano area, in reading order.
- `get_loteo_context`: real lots with their data and position, plus m² per plano unit, USD/m², manzanas and naming.
- `get_draft_neighbors`: the closest real lots to one draft.
- `create_lots` creates up to 50 lots directly in a loteo. Each item needs a name and a
  positive price and can include `photo_paths` in display order plus an optional
  `blueprint_coordinates` polygon. The default preview validates local files. With
  `dry_run: false`, photos upload before the lot is saved, and the result identifies
  successful and failed items individually. Retry failed items only. The backend needs
  the version of `POST /lots` that saves `image_urls` on creation.
- `create_lots_from_drafts`: creates up to 50 lots from drafts; it can't touch existing lots.
- `get_lot` reads the full record, including photo URLs and polygons. Find the ID with
  `get_loteo_context`.
- `update_lots` edits one to 50 lots by ID. Each item can update the name, slug, status,
  price, area, manzana, chip label (`badge_label`, up to 6 characters), frente, fondo,
  orientation, comments, selling advisor, loteo, polygons or photos. Omit fields to keep
  them and use `null` to clear optional values. Without a chip label the visor shows
  manzana + number ("D11"), so only set it for lots where that isn't right.
  Moving a lot clears its plano and panorama polygons unless you supply replacements.
  Run with the default `dry_run: true` to see before and after values. Use
  `dry_run: false` to save with the same permissions as `PATCH /lots/{id}`.
  Lots are saved individually. Retry failed items only.
  - Send `photo_paths` to replace photos with local files in display order. Supply
    `image_urls` to retain or reorder existing HTTPS links before the new files.
    Send `image_urls: []` to clear the photos or omit both fields to keep them.
    All uploads for a lot must succeed before its changes are saved.
- `discard_drafts`: deletes drafts that aren't lots (streets, green spaces).

For buildings (editor-deptos), the unit data comes from a JSON put together from the developer's
price list, so loading the next building is mostly writing its file:

- `list_buildings`: buildings of the account.
- `preview_building_units`: compares the JSON with the saved units and shows before/after per unit,
  codes found on one side only and fields with nowhere to go (patio). `price_usd` goes into the
  unit's fixed USD price, the same one editor-deptos edits. Saves nothing.
- `apply_building_units`: saves what the preview shows, unit by unit, only the fields that differ.
  Never creates or deletes units; `code_map` pairs codes named differently in the editor.

## Running it

```bash
cd tools/notry-mcp && npm install
claude mcp add notry -s local \
  -e NOTRY_EMAIL=... -e NOTRY_PASSWORD=... \
  -e NOTRY_API_BASE=http://localhost:8000/api/v1 \
  -- node "$PWD/src/server.js"
```

`NOTRY_API_BASE` defaults to the local back. `NOTRY_ORG_ID` is only needed for super_admin accounts.
Use a test account: whatever the tools write lands in the shared database.

`npm test` runs the geometry, building, loteo and lot tests.
