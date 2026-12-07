<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="2.0"
xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"
xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"
xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
xmlns:xhtml="http://www.w3.org/1999/xhtml">
<xsl:output method="html" indent="yes" encoding="UTF-8"/>

<xsl:template match="/">
<xsl:variable name="sitemap_loc" select="sitemap:sitemapindex/sitemap:sitemap/sitemap:loc"/>
<xsl:variable name="sitemap_loc_slash" select="substring-after($sitemap_loc,'://')"/>
<xsl:variable name="url_loc" select="sitemap:urlset/sitemap:url/sitemap:loc"/>
<xsl:variable name="url_loc_slash" select="substring-after($url_loc,'://')"/>

<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title><xsl:choose>
<xsl:when test="sitemap:sitemapindex/sitemap:sitemap/sitemap:loc">XML Sitemap Index — <xsl:value-of select="substring-before($sitemap_loc_slash,'/')"/></xsl:when>
<xsl:when test="sitemap:urlset/sitemap:url/sitemap:loc and substring-before($url_loc_slash,'/')!=''">XML Sitemap — <xsl:value-of select="substring-before($url_loc_slash,'/')"/></xsl:when>
<xsl:otherwise>XML Sitemap</xsl:otherwise>
</xsl:choose></title>
<style>
  :root {
    --bg: #060609;
    --card: rgba(20, 21, 29, 0.85);
    --border: rgba(255, 255, 255, 0.1);
    --fg: #f4f1ea;
    --muted: #9b99a2;
    --accent: #e5a93c;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 32px 16px 64px;
    background: radial-gradient(circle at top left, rgba(229,169,60,0.12), transparent 45%), var(--bg);
    color: var(--fg);
    font-family: -apple-system, BlinkMacSystemFont, "Plus Jakarta Sans", "Segoe UI", sans-serif;
    line-height: 1.5;
  }
  .wrap { max-width: 1060px; margin: 0 auto; }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 20px 24px;
    border-radius: 20px;
    background: var(--card);
    border: 1px solid var(--border);
    margin-bottom: 20px;
  }
  h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
  .sub { margin: 4px 0 0; font-size: 13px; color: var(--muted); }
  .nav-links { display: flex; gap: 10px; flex-wrap: wrap; }
  .btn {
    display: inline-flex;
    align-items: center;
    padding: 8px 14px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: rgba(255,255,255,0.05);
    color: var(--fg);
    font-size: 12.5px;
    font-weight: 600;
    text-decoration: none;
  }
  .btn:hover { border-color: rgba(229,169,60,0.55); color: var(--accent); }
  .table-wrap {
    overflow-x: auto;
    border-radius: 20px;
    background: var(--card);
    border: 1px solid var(--border);
  }
  table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
  th {
    text-align: left;
    padding: 13px 16px;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 11px 16px;
    border-bottom: 1px solid rgba(255,255,255,0.06);
    word-break: break-word;
  }
  tr:last-child td { border-bottom: 0; }
  tr:hover td { background: rgba(255,255,255,0.03); }
  td a { color: var(--accent); text-decoration: none; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
  td a:hover { text-decoration: underline; }
  .num { color: var(--muted); width: 52px; font-variant-numeric: tabular-nums; }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div>
      <h1><xsl:choose>
        <xsl:when test="sitemap:sitemapindex/sitemap:sitemap/sitemap:loc">XML Sitemap Index</xsl:when>
        <xsl:otherwise>XML Sitemap</xsl:otherwise>
      </xsl:choose></h1>
      <p class="sub"><xsl:choose>
        <xsl:when test="count(sitemap:sitemapindex/sitemap:sitemap)&gt;0">Contains <xsl:value-of select="count(sitemap:sitemapindex/sitemap:sitemap)"/> child sitemaps</xsl:when>
        <xsl:when test="count(sitemap:urlset/sitemap:url)&gt;0">Contains <xsl:value-of select="count(sitemap:urlset/sitemap:url)"/> indexed URLs</xsl:when>
        <xsl:otherwise>No entries found</xsl:otherwise>
      </xsl:choose></p>
    </div>
    <div class="nav-links">
      <a class="btn" href="/">Home</a>
      <a class="btn" href="/sitemap.html">HTML Sitemap</a>
      <a class="btn" href="/sitemap_index.xml">Sitemap Index</a>
    </div>
  </div>
  <xsl:apply-templates/>
</div>
</body>
</html>
</xsl:template>

<xsl:template match="sitemap:sitemapindex">
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Sitemap Location</th>
          <xsl:if test="sitemap:sitemap/sitemap:lastmod"><th>Last Modified</th></xsl:if>
        </tr>
      </thead>
      <tbody>
        <xsl:for-each select="sitemap:sitemap">
          <tr>
            <td class="num"><xsl:value-of select="position()"/></td>
            <td><a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a></td>
            <xsl:if test="sitemap:lastmod"><td><xsl:value-of select="substring(sitemap:lastmod,1,19)"/></td></xsl:if>
          </tr>
        </xsl:for-each>
      </tbody>
    </table>
  </div>
</xsl:template>

<xsl:template match="sitemap:urlset">
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>URL Location</th>
          <xsl:if test="sitemap:url/sitemap:changefreq"><th>Change Freq</th></xsl:if>
          <xsl:if test="sitemap:url/sitemap:priority"><th>Priority</th></xsl:if>
        </tr>
      </thead>
      <tbody>
        <xsl:for-each select="sitemap:url">
          <tr>
            <td class="num"><xsl:value-of select="position()"/></td>
            <td><a href="{sitemap:loc}"><xsl:value-of select="sitemap:loc"/></a></td>
            <xsl:if test="sitemap:changefreq"><td><xsl:value-of select="sitemap:changefreq"/></td></xsl:if>
            <xsl:if test="sitemap:priority"><td><xsl:value-of select="sitemap:priority"/></td></xsl:if>
          </tr>
        </xsl:for-each>
      </tbody>
    </table>
  </div>
</xsl:template>
</xsl:stylesheet>