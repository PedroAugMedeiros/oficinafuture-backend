# OFICINAFUTURE — Frontend

App Expo / React Native Web (expo-router + axios): ordens de serviço, pessoas
(clientes/fornecedores), veículos e estoque.

## Rodar

```bash
npm install
cp .env.example .env   # ajuste a URL da API
npm run web            # desenvolvimento (web)
npm start              # Expo (Android/iOS/web)
```

## Variáveis de ambiente

| Variável              | Descrição                                             |
| --------------------- | ----------------------------------------------------- |
| `EXPO_PUBLIC_API_URL` | URL base da API, sem barra final (ex.: `http://localhost:8000/api`). Sem ela, usa o fallback `http://localhost:8000/api`. |

## Build web (deploy)

```bash
npm run export:web     # gera dist/ (publish do netlify.toml)
```

No Netlify, defina `EXPO_PUBLIC_API_URL` nas variáveis de ambiente do site
antes do build (variáveis `EXPO_PUBLIC_*` são embutidas no bundle).
