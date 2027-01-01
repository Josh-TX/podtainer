package api

import (
	"encoding/json"
	"net/http"
	"os"

	"podtainer/internal/config"
	"podtainer/internal/favorites"
)

type pathFavorite struct {
	favorites.Path
	Missing bool `json:"missing"` // not an existing directory
}

func writePathFavorites(w http.ResponseWriter, list []favorites.Path) {
	out := make([]pathFavorite, len(list))
	for i, f := range list {
		info, err := os.Stat(f.Path)
		out[i] = pathFavorite{Path: f, Missing: err != nil || !info.IsDir()}
	}
	writeJSON(w, map[string]any{"favorites": out})
}

func getPathFavorites(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		list, err := favorites.LoadPaths(cfg.PathFavoritesFile)
		if err != nil {
			writeErr(w, 500, err)
			return
		}
		writePathFavorites(w, list)
	}
}

// setPathFavorites replaces the whole ordered list.
func setPathFavorites(cfg *config.Config) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Favorites []favorites.Path `json:"favorites"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			writeErr(w, 400, err)
			return
		}
		if err := favorites.NormalizePaths(body.Favorites); err != nil {
			writeErr(w, 400, err)
			return
		}
		if err := favorites.SavePaths(cfg.PathFavoritesFile, body.Favorites); err != nil {
			writeErr(w, 500, err)
			return
		}
		writePathFavorites(w, body.Favorites)
	}
}
