<?xml version="1.0" encoding="UTF-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="xml" omit-xml-declaration="yes"/>
  <xsl:template match="/record">
    <item id="{id}"><label><xsl:value-of select="name"/></label><text><xsl:value-of select="description"/></text></item>
  </xsl:template>
</xsl:stylesheet>
