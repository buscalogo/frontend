<template>
  <section id="buscalogo-dns" class="p-6 sm:p-8 rounded-2xl border-2 border-[var(--bl-amber)] bg-[var(--bl-surface)] text-[var(--bl-ink)]">
    <h2 class="text-2xl font-bold mb-2">Só quero abrir os sites da rede</h2>
    <p class="text-base text-[var(--bl-muted)] mb-6">
      O <strong class="text-[var(--bl-ink)]">BuscaLogo DNS</strong> faz seu computador abrir os sites que terminam em
      <strong class="text-[var(--bl-ink)]">.bl</strong> e <strong class="text-[var(--bl-ink)]">.lo</strong>.
      Não precisa criar conta nem configurar nada.
    </p>

    <p v-if="system === 'mobile'" class="mb-4 p-3 rounded-lg bg-[var(--bl-amber-soft)] text-sm">
      Ainda não funciona no celular. Abra esta página no computador para baixar.
    </p>

    <div class="flex flex-col sm:flex-row gap-3">
      <a v-for="d in downloads" :key="d.id" :href="d.url"
        :class="[
          'flex-1 px-5 py-3 rounded-xl text-center font-semibold transition-colors',
          d.id === system || system === 'mobile' || system === 'other'
            ? 'bl-btn-accent'
            : 'border border-[var(--bl-border)] hover:border-[var(--bl-amber)]'
        ]">
        {{ d.label }}
        <span class="block text-xs font-normal opacity-90">{{ d.detail }}</span>
      </a>
    </div>

    <div class="mt-6 grid md:grid-cols-2 gap-6 text-sm">
      <div>
        <h3 class="font-semibold mb-2">No Windows</h3>
        <ol class="list-decimal list-inside space-y-1 text-[var(--bl-muted)]">
          <li>Abra o arquivo que você baixou.</li>
          <li>
            Se aparecer “O Windows protegeu o computador”, clique em <strong>Mais informações</strong> e em
            <strong>Executar assim mesmo</strong>. O aviso aparece porque o instalador ainda não tem assinatura digital.
          </li>
          <li>Clique em <strong>Instalar</strong> e espere menos de um minuto.</li>
          <li>Clique em <strong>Abrir o BuscaLogo</strong>.</li>
        </ol>
      </div>
      <div>
        <h3 class="font-semibold mb-2">No Ubuntu ou Debian</h3>
        <p class="text-[var(--bl-muted)] mb-2">Na pasta onde o arquivo foi salvo, abra o terminal e rode:</p>
        <pre class="p-3 rounded-lg bg-[var(--bl-bg)] border border-[var(--bl-border)] text-xs whitespace-pre-wrap break-all">sudo apt install ./{{ debFile }}</pre>
      </div>
    </div>

    <p class="mt-6 text-sm text-[var(--bl-muted)]">
      <strong class="text-[var(--bl-ink)]">Para abrir um site,</strong> digite o nome na barra do navegador, como
      <strong class="text-[var(--bl-ink)]">buscalogo.bl</strong>. No Chrome, Edge e Brave, na primeira visita a cada site
      coloque uma barra no final: <strong class="text-[var(--bl-ink)]">buscalogo.bl/</strong>
    </p>

    <p class="mt-4 text-sm text-[var(--bl-muted)]">
      <strong class="text-[var(--bl-ink)]">Quer um domínio seu?</strong> Depois de instalar, abra
      <a href="https://registro.bl/" class="underline hover:text-[var(--bl-amber)]">registro.bl</a>, procure um nome e
      registre. O programa é a sua conta, sem e-mail nem senha. Quem já tem a versão 0.1.27 precisa instalar esta por cima.
    </p>

    <p class="mt-6 text-xs text-[var(--bl-muted)]">
      Versão {{ version }}, em teste. O instalador adiciona o certificado da rede BuscaLogo ao computador, para os sites
      abrirem sem aviso de segurança. O resto da sua internet continua igual, e desinstalar desfaz tudo.
      Não instale junto com o BuscaLogo Agent.
      <a :href="releaseUrl" target="_blank" rel="noopener noreferrer" class="underline hover:text-[var(--bl-amber)]">Detalhes da versão</a>
    </p>
  </section>
</template>

<script setup>
// Ao publicar uma versão nova do BuscaLogo DNS, basta trocar este número.
const version = '0.1.35'
const repo = 'https://github.com/buscalogo/buscalogo-lauche/releases'
const base = `${repo}/download/dns-v${version}`
const releaseUrl = `${repo}/tag/dns-v${version}`
const debFile = `buscalogo-dns_${version}_amd64.deb`

const downloads = [
  { id: 'windows', label: 'Baixar para Windows', detail: 'Windows 10 ou 11 · 13 MB', url: `${base}/BuscaLogoDNS-${version}-setup.exe` },
  { id: 'linux', label: 'Baixar para Linux', detail: 'Ubuntu ou Debian (.deb) · 51 MB', url: `${base}/${debFile}` }
]

const ua = navigator.userAgent
const system = /Android|iPhone|iPad|Mobile/i.test(ua) ? 'mobile'
  : /Windows/i.test(ua) ? 'windows'
    : /Linux/i.test(ua) ? 'linux'
      : 'other'
</script>
