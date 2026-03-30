# English Focus Reader

GitHub에 바로 업로드할 수 있도록 정리한 React + Vite 프로젝트입니다.

## 포함 파일
- `src/App.jsx`
- `src/main.jsx`
- `src/style.css`
- `index.html`
- `package.json`
- `package-lock.json`
- `vite.config.js`
- `netlify.toml`
- `.gitignore`
- `.nvmrc`

## 로컬 실행
```bash
npm install
npm run dev
```

## 빌드
```bash
npm run build
```

## GitHub 업로드 순서
1. 새 GitHub 저장소를 만듭니다.
2. 이 ZIP 파일의 압축을 풉니다.
3. 압축 해제된 파일들을 저장소 루트에 업로드합니다.
4. 커밋합니다.

## Netlify 연결 배포
- Build command: `npm run build`
- Publish directory: `dist`

`netlify.toml`에 기본 설정이 포함되어 있습니다.
