{
    "name": "PayoutTrace Sales Export",
    "version": "19.0.0.2.1",
    "summary": "Export scoped, confirmed IDR marketplace orders for local reconciliation",
    "description": "Read-only sales export wizard for offline payout reconciliation.",
    "category": "Sales/Sales",
    "author": "Prianto Sanema Wau",
    "license": "Other OSI approved licence",
    "depends": ["base", "sale_management"],
    "data": [
        "security/ir.model.access.csv",
        "security/export_rules.xml",
        "views/export_wizard.xml",
    ],
    "images": [
        "static/description/cover.png",
        "static/description/export-wizard.png",
        "static/description/export-result.png",
    ],
    "installable": True,
    "application": True,
    "auto_install": False,
}
