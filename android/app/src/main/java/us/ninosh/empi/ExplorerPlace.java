package us.ninosh.empi;

/** The folder and file the Explorer was last on: a pane left a moment ago comes back to them. */
final class ExplorerPlace {
    private static String pane;
    static String dir = "";
    static String file;

    private ExplorerPlace() {}

    static boolean was(String paneId) {
        return paneId.equals(pane);
    }

    static void keep(String paneId, String dirPath, String openFile) {
        pane = paneId;
        dir = dirPath;
        file = openFile;
    }
}
