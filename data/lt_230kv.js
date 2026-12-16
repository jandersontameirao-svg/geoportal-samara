/* Traçado da LT 230 kV — opcional.
   Enquanto estiver null, o mapa funciona normalmente (sem traçado nem distâncias).
   Para ativar, substitua o valor por um GeoJSON de linha, por exemplo:

   window.LT_230KV = {
     "type": "FeatureCollection",
     "features": [
       { "type": "Feature", "properties": { "nome": "LT 230 kV" },
         "geometry": { "type": "LineString",
           "coordinates": [ [-57.65, -19.00], [-55.80, -20.40], [-54.60, -20.45] ] } }
     ]
   };

   Aceita LineString ou MultiLineString (coordenadas em [longitude, latitude], WGS84).
   Basta me enviar o shapefile/KML do traçado que eu converto e preencho aqui. */
window.LT_230KV = null;
