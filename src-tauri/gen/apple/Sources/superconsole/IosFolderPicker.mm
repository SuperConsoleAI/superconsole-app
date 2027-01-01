#import <UIKit/UIKit.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>
#import <Foundation/Foundation.h>

typedef void (*ScFolderPickerCallback)(const char * _Nullable path, void * _Nullable ctx);

@interface ScIosFolderPickerDelegate : NSObject <UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate>
@property (nonatomic, assign) ScFolderPickerCallback callback;
@property (nonatomic, assign) void *ctx;
@property (nonatomic, assign) BOOL completed;
@end

static ScIosFolderPickerDelegate *gActivePickerDelegate = nil;

@implementation ScIosFolderPickerDelegate

- (void)finishWithPath:(NSString * _Nullable)path {
    if (self.completed) return;
    self.completed = YES;
    ScFolderPickerCallback cb = self.callback;
    void *ctx = self.ctx;
    gActivePickerDelegate = nil;
    if (cb) {
        cb(path ? [path UTF8String] : NULL, ctx);
    }
}

- (void)documentPicker:(UIDocumentPickerViewController *)controller didPickDocumentsAtURLs:(NSArray<NSURL *> *)urls {
    NSURL *url = urls.firstObject;
    if (!url) {
        [self finishWithPath:nil];
        return;
    }

    [url startAccessingSecurityScopedResource];

    // Persist security-scoped bookmark so access survives app restarts
    NSError *err = nil;
    NSData *bookmark = [url bookmarkDataWithOptions:0
                     includingResourceValuesForKeys:nil
                                      relativeToURL:nil
                                              error:&err];
    if (bookmark) {
        NSUserDefaults *defaults = [NSUserDefaults standardUserDefaults];
        NSMutableArray<NSData *> *existing = [[defaults arrayForKey:@"sc_ios_folder_bookmarks"] mutableCopy];
        if (!existing) existing = [NSMutableArray array];
        [existing addObject:bookmark];
        [defaults setObject:existing forKey:@"sc_ios_folder_bookmarks"];
        [defaults synchronize];
    }

    [self finishWithPath:url.path];
}

- (void)documentPickerWasCancelled:(UIDocumentPickerViewController *)controller {
    [self finishWithPath:nil];
}

- (void)presentationControllerDidDismiss:(UIPresentationController *)presentationController {
    [self finishWithPath:nil];
}

@end

static UIViewController * _Nullable sc_top_view_controller(void) {
    UIWindow *keyWindow = nil;
    for (UIScene *scene in [UIApplication sharedApplication].connectedScenes) {
        if (scene.activationState == UISceneActivationStateForegroundActive &&
            [scene isKindOfClass:[UIWindowScene class]]) {
            UIWindowScene *ws = (UIWindowScene *)scene;
            for (UIWindow *w in ws.windows) {
                if (w.isKeyWindow) {
                    keyWindow = w;
                    break;
                }
            }
            if (!keyWindow) keyWindow = ws.windows.firstObject;
            if (keyWindow) break;
        }
    }
    UIViewController *vc = keyWindow.rootViewController;
    while (vc.presentedViewController) {
        vc = vc.presentedViewController;
    }
    return vc;
}

__attribute__((constructor))
static void sc_ios_restore_folder_bookmarks(void) {
    dispatch_async(dispatch_get_main_queue(), ^{
        NSArray<NSData *> *bookmarks = [[NSUserDefaults standardUserDefaults] arrayForKey:@"sc_ios_folder_bookmarks"];
        if (!bookmarks) return;
        for (NSData *data in bookmarks) {
            BOOL stale = NO;
            NSError *err = nil;
            NSURL *url = [NSURL URLByResolvingBookmarkData:data
                                                   options:0
                                             relativeToURL:nil
                                       bookmarkDataIsStale:&stale
                                                     error:&err];
            if (url) {
                [url startAccessingSecurityScopedResource];
            }
        }
    });
}

extern "C" void sc_ios_pick_folder(ScFolderPickerCallback callback, void *ctx) {
    dispatch_async(dispatch_get_main_queue(), ^{
        UIViewController *presenter = sc_top_view_controller();
        if (!presenter) {
            if (callback) callback(NULL, ctx);
            return;
        }

        UIDocumentPickerViewController *picker =
            [[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[UTTypeFolder]];
        picker.allowsMultipleSelection = NO;

        ScIosFolderPickerDelegate *delegate = [[ScIosFolderPickerDelegate alloc] init];
        delegate.callback = callback;
        delegate.ctx = ctx;
        gActivePickerDelegate = delegate;

        picker.delegate = delegate;
        picker.presentationController.delegate = delegate;

        [presenter presentViewController:picker animated:YES completion:nil];
    });
}

