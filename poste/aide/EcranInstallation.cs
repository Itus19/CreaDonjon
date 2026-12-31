// ADR 0220 — l'écran-titre pendant que l'installateur remplace l'app.
//
// Windows ne remplace pas un programme ouvert : l'app doit être fermée. Ce
// petit programme, copié hors du dossier d'installation, montre à sa place la
// dernière image de l'écran de démarrage et fait bouger la barre. Il se ferme
// quand l'app rouverte efface le témoin. Il ne lit que ses arguments, n'écrit
// que le témoin et n'emploie pas le réseau.
//
// Compilé à la construction par le `csc.exe` de Windows (C# 5) : aucune
// dépendance, une dizaine de Ko.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;

static class Programme
{
    [DllImport("user32.dll")]
    static extern bool SetProcessDPIAware();

    // Arguments : image, témoin, icône, x, y, largeur, hauteur de la fenêtre, puis x, y, largeur, hauteur de la barre (en pixels d'écran).
    [STAThread]
    static int Main(string[] args)
    {
        if (args.Length != 11) return 2;
        SetProcessDPIAware();
        int[] n = Array.ConvertAll(args, delegate(string a) { int v; return int.TryParse(a, out v) ? v : 0; });
        Application.EnableVisualStyles();
        Application.Run(new Ecran(args[0], args[1], args[2], new Rectangle(n[3], n[4], n[5], n[6]), new Rectangle(n[7], n[8], n[9], n[10])));
        return 0;
    }
}

sealed class Ecran : Form
{
    // Au-delà, l'installation a échoué : mieux vaut disparaître que mentir.
    static readonly TimeSpan Limite = TimeSpan.FromMinutes(10);
    const double Tour = 1.6;

    readonly Image image;
    readonly string temoin;
    readonly Rectangle barre;
    readonly DateTime debut = DateTime.UtcNow;
    readonly Timer horloge = new Timer();

    public Ecran(string cheminImage, string cheminTemoin, string cheminIcone, Rectangle place, Rectangle placeBarre)
    {
        temoin = cheminTemoin;
        barre = placeBarre;
        // Une copie en mémoire : le fichier reste libre.
        using (MemoryStream flux = new MemoryStream(File.ReadAllBytes(cheminImage)))
        using (Image lue = Image.FromStream(flux)) image = new Bitmap(lue);
        Text = "Antre Nous, installation en cours";
        AccessibleDescription = "L'app se rouvre seule d'ici une à deux minutes.";
        if (File.Exists(cheminIcone)) Icon = Icon.ExtractAssociatedIcon(cheminIcone);
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        AutoScaleMode = AutoScaleMode.None;
        Bounds = place;
        BackColor = Color.FromArgb(14, 21, 26);
        DoubleBuffered = true;
        horloge.Interval = 33;
        horloge.Tick += delegate { Avancer(); };
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        // Le témoin dit à l'app qu'elle peut se fermer ; l'app rouverte l'efface.
        File.WriteAllText(temoin, "");
        horloge.Start();
    }

    void Avancer()
    {
        if (!File.Exists(temoin) || DateTime.UtcNow - debut > Limite) Close();
        else Invalidate(Rectangle.Inflate(barre, 2, 2)); // le lissage déborde d'un pixel, qui laisserait une traînée
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        e.Graphics.DrawImage(image, new Rectangle(Point.Empty, ClientSize));
        double temps = (DateTime.UtcNow - debut).TotalSeconds / Tour;
        double part = temps - Math.Floor(temps);
        int largeur = (int)(barre.Width * 0.3);
        int x = barre.X - largeur + (int)((barre.Width + largeur) * part);
        Rectangle morceau = Rectangle.Intersect(barre, new Rectangle(x, barre.Y, largeur, barre.Height));
        if (morceau.Width < barre.Height) return;
        e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
        using (GraphicsPath forme = new GraphicsPath())
        using (Brush or = new SolidBrush(Color.FromArgb(222, 166, 69)))
        {
            int d = morceau.Height;
            forme.AddArc(morceau.X, morceau.Y, d, d, 90, 180);
            forme.AddArc(morceau.Right - d, morceau.Y, d, d, 270, 180);
            forme.CloseFigure();
            e.Graphics.FillPath(or, forme);
        }
    }
}
